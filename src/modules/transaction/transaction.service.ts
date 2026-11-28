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
import { TransactionCategory } from 'src/database/typeorm-entities/transaction-category.entity';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { adjustPocketBalance, roundMoney } from './pocket-balance';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { TransferService } from './transfer.service';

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
    @InjectRepository(TransactionCategory)
    private categoriesRepository: Repository<TransactionCategory>,
    @InjectDataSource()
    private dataSource: DataSource,
    private transferService: TransferService,
  ) {}

  async createTransaction(userId: string, props: CreateTransactionDto) {
    let moneyPocket: MoneyPocket | null;
    let transactionCategories: TransactionCategory[];

    try {
      moneyPocket = await this.moneyPocketRepository.findOneBy({
        id: props.moneyPocketId,
        user: { id: userId },
      });

      transactionCategories = props.categoryIds?.length
        ? await this.categoriesRepository.find({
            where: { id: In(props.categoryIds) },
          })
        : [];
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving related fields',
      );
    }

    if (!moneyPocket) {
      throw new BadRequestException('Money pocket not found with given id');
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const transaction = manager.create(Transaction, {
          amount: props.amount,
          currency: moneyPocket.currency,
          name: props.transactionName,
          vendorName: props.vendorName ?? '',
          kind: TransactionKind.REGULAR,
          transactionTime: props.transactionTime,
          moneyPocket: { id: moneyPocket.id },
          categories: transactionCategories,
        });
        const savedTransaction = await manager.save(transaction);
        await adjustPocketBalance(manager, moneyPocket.id, props.amount);
        return savedTransaction;
      });
    } catch (error) {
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
        relations: ['moneyPocket', 'categories'],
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
        relations: ['moneyPocket', 'categories'],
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
