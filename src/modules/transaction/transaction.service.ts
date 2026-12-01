import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { DataSource, In, Repository } from 'typeorm';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { adjustPocketBalance, roundMoney } from './pocket-balance';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { TransferService } from './transfer.service';
import { CategoryService } from 'src/modules/category/category.service';
import { Receipt } from 'src/database/typeorm-entities/receipt.entity';
import { randomUUID } from 'crypto';

/**
 * Regular income and spending. Pocket balances are kept in sync through
 * adjustPocketBalance; transfers between pockets live in TransferService.
 */
@Injectable()
export class TransactionService {
  constructor(
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectRepository(MoneyPocket)
    private moneyPocketRepository: Repository<MoneyPocket>,
    @InjectRepository(Receipt)
    private receiptRepository: Repository<Receipt>,
    @InjectDataSource()
    private dataSource: DataSource,
    private transferService: TransferService,
    private categoryService: CategoryService,
  ) {}

  async createTransaction(userId: string, props: CreateTransactionDto) {
    const [saved] = await this.createTransactions(userId, [props]);
    return saved;
  }

  /**
   * Creates several transactions at once, all or nothing: used for a receipt
   * split across categories and for statement imports. A receipt may be shared
   * by several of them, but only if no earlier transaction uses it yet.
   */
  async createTransactions(userId: string, items: CreateTransactionDto[]) {
    const pocketIds = [...new Set(items.map((item) => item.moneyPocketId))];
    let pockets: MoneyPocket[];
    try {
      pockets = await this.moneyPocketRepository.findBy({
        id: In(pocketIds),
        user: { id: userId },
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving related fields',
      );
    }
    if (pockets.length !== pocketIds.length) {
      throw new BadRequestException('Money pocket not found with given id');
    }
    const pocketById = new Map(pockets.map((pocket) => [pocket.id, pocket]));

    // Each distinct category is checked once, however many rows use it
    const categoryIds = [
      ...new Set(items.map((item) => item.categoryId).filter(Boolean)),
    ] as string[];
    const categories = new Map<string, { id: string } | null | undefined>();
    for (const id of categoryIds) {
      categories.set(
        id,
        await this.categoryService.resolveForTransaction(userId, id),
      );
    }

    const receiptIds = [
      ...new Set(items.map((item) => item.receiptId).filter(Boolean)),
    ] as string[];
    if (receiptIds.length > 0) {
      const owned = await this.receiptRepository.findBy({
        id: In(receiptIds),
        user: { id: userId },
      });
      if (owned.length !== receiptIds.length) {
        throw new BadRequestException('Receipt not found');
      }
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        if (receiptIds.length > 0) {
          // Locked so a double submit can't attach the same receipt twice
          await manager.find(Receipt, {
            where: { id: In(receiptIds) },
            lock: { mode: 'pessimistic_write' },
          });
          const used = await manager.count(Transaction, {
            where: { receipt: { id: In(receiptIds) } },
          });
          if (used > 0) {
            throw new BadRequestException(
              'Receipt is already attached to a transaction',
            );
          }
        }

        const transactions = items.map((props) => {
          const category =
            props.categoryId && !props.asTransfer
              ? categories.get(props.categoryId)
              : null;
          return manager.create(Transaction, {
            amount: props.amount,
            currency: pocketById.get(props.moneyPocketId)!.currency,
            name: props.transactionName,
            vendorName: props.vendorName ?? '',
            kind: props.asTransfer
              ? TransactionKind.TRANSFER
              : TransactionKind.REGULAR,
            // A lone side of a transfer; linking can add the other side later
            ...(props.asTransfer ? { transferId: randomUUID() } : {}),
            transactionTime: props.transactionTime,
            moneyPocket: { id: props.moneyPocketId },
            category: category ? { id: category.id } : null,
            ...(props.receiptId ? { receipt: { id: props.receiptId } } : {}),
          });
        });
        const saved = await manager.save(transactions, { chunk: 200 });

        // One balance update per pocket
        const totals = new Map<string, number>();
        for (const props of items) {
          totals.set(
            props.moneyPocketId,
            (totals.get(props.moneyPocketId) ?? 0) + props.amount,
          );
        }
        for (const [pocketId, total] of totals) {
          await adjustPocketBalance(manager, pocketId, roundMoney(total));
        }
        return saved;
      });
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException(
        error,
        'Error while creating transaction',
      );
    }
  }

  /** Throws NotFoundException unless the transaction belongs to userId. */
  async getTransactionById(userId: string, id: string) {
    let transaction: Transaction | null;
    try {
      transaction = await this.transactionRepository.findOne({
        where: { id, moneyPocket: { user: { id: userId } } },
        relations: ['moneyPocket', 'category'],
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Failed to retrieve transaction',
      );
    }

    if (!transaction) {
      throw new NotFoundException('Transaction with given id not found');
    }

    return transaction;
  }

  async getTransactions(userId: string) {
    try {
      return await this.transactionRepository.find({
        where: { moneyPocket: { user: { id: userId } } },
        relations: ['moneyPocket', 'category'],
        order: { transactionTime: 'DESC' },
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Failed to retrieve transactions',
      );
    }
  }

  async updateTransaction(
    userId: string,
    transactionId: string,
    updateTransactionDto: UpdateTransactionDto,
  ) {
    const transaction = await this.getTransactionById(userId, transactionId);
    const previousAmount = transaction.amount;

    if (
      transaction.kind === TransactionKind.TRANSFER &&
      updateTransactionDto.amount !== undefined &&
      updateTransactionDto.amount !== previousAmount
    ) {
      // Changing one leg would leave the other pocket out of sync
      throw new BadRequestException(
        'The amount of a transfer cannot be edited. Delete the transfer and create it again.',
      );
    }

    if (updateTransactionDto.amount !== undefined) {
      transaction.amount = updateTransactionDto.amount;
    }
    if (updateTransactionDto.transactionName) {
      transaction.name = updateTransactionDto.transactionName;
    }
    if (updateTransactionDto.vendorName !== undefined) {
      transaction.vendorName = updateTransactionDto.vendorName;
    }
    if (updateTransactionDto.transactionTime) {
      transaction.transactionTime = updateTransactionDto.transactionTime;
    }
    const category = await this.categoryService.resolveForTransaction(
      userId,
      updateTransactionDto.categoryId,
    );
    if (category !== undefined) {
      transaction.category = category;
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const savedTransaction = await manager.save(transaction);
        await adjustPocketBalance(
          manager,
          transaction.moneyPocket.id,
          roundMoney(transaction.amount - previousAmount),
        );
        return savedTransaction;
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Failed to update transaction',
      );
    }
  }

  /**
   * Files several of the user's regular transactions under categories, all or
   * nothing. Amounts don't change, so pocket balances stay as they are.
   */
  async setCategories(
    userId: string,
    updates: { transactionId: string; categoryId: string }[],
  ) {
    const byTransaction = new Map(
      updates.map((update) => [update.transactionId, update.categoryId]),
    );
    const owned = await this.transactionRepository.find({
      where: {
        id: In([...byTransaction.keys()]),
        kind: TransactionKind.REGULAR,
        moneyPocket: { user: { id: userId } },
      },
      select: { id: true },
    });
    if (owned.length !== byTransaction.size) {
      throw new NotFoundException('Some of these transactions were not found');
    }

    // Each distinct category is checked once, then updated in one statement
    const byCategory = new Map<string, string[]>();
    for (const [transactionId, categoryId] of byTransaction) {
      byCategory.set(categoryId, [
        ...(byCategory.get(categoryId) ?? []),
        transactionId,
      ]);
    }
    for (const categoryId of byCategory.keys()) {
      await this.categoryService.resolveForTransaction(userId, categoryId);
    }

    await this.dataSource.transaction(async (manager) => {
      for (const [categoryId, ids] of byCategory) {
        await manager.update(
          Transaction,
          { id: In(ids) },
          { category: { id: categoryId } },
        );
      }
    });
    return { updated: byTransaction.size };
  }

  async deleteTransaction(userId: string, id: string) {
    const transactionToRemove = await this.getTransactionById(userId, id);

    // Deleting either leg of a transfer deletes the whole transfer
    if (transactionToRemove.transferId) {
      return this.transferService.deleteTransfer(
        userId,
        transactionToRemove.transferId,
      );
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const removedTransaction =
          await manager.softRemove(transactionToRemove);
        await adjustPocketBalance(
          manager,
          transactionToRemove.moneyPocket.id,
          -transactionToRemove.amount,
        );
        return removedTransaction;
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Failed to delete transaction',
      );
    }
  }
}
