import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, In, Repository } from 'typeorm';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { adjustPocketBalance } from './pocket-balance';

export type Transfer = {
  transferId: string;
  outgoing: Transaction;
  incoming: Transaction;
};

/**
 * A transfer moves money between two of the user's own pockets. It's stored
 * as two transactions (kind = transfer) sharing a transferId: a negative one
 * in the source pocket and a positive one in the destination. Because they
 * aren't income or spending, summaries leave them out.
 */
@Injectable()
export class TransferService {
  constructor(
    @InjectRepository(MoneyPocket)
    private moneyPocketRepository: Repository<MoneyPocket>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectDataSource()
    private dataSource: DataSource,
  ) {}

  async createTransfer(
    userId: string,
    dto: CreateTransferDto,
  ): Promise<Transfer> {
    if (dto.fromPocketId === dto.toPocketId) {
      throw new BadRequestException('Cannot transfer to the same pocket');
    }

    let pockets: MoneyPocket[];
    try {
      pockets = await this.moneyPocketRepository.findBy({
        id: In([dto.fromPocketId, dto.toPocketId]),
        user: { id: userId },
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving pockets',
      );
    }
    const from = pockets.find((pocket) => pocket.id === dto.fromPocketId);
    const to = pockets.find((pocket) => pocket.id === dto.toPocketId);
    if (!from || !to) {
      throw new BadRequestException('Money pocket not found with given id');
    }

    const sameCurrency = from.currency === to.currency;
    if (!sameCurrency && dto.receivedAmount === undefined) {
      throw new BadRequestException(
        `receivedAmount is required when transferring from ${from.currency} to ${to.currency}`,
      );
    }
    const receivedAmount = sameCurrency ? dto.amount : dto.receivedAmount!;

    const transferId = randomUUID();
    const transactionTime = dto.transactionTime ?? new Date().toISOString();
    const note = dto.note?.trim();

    try {
      return await this.dataSource.transaction(async (manager) => {
        const outgoing = await manager.save(
          manager.create(Transaction, {
            amount: -dto.amount,
            currency: from.currency,
            name: note || `Transfer to ${to.name}`,
            vendorName: '',
            kind: TransactionKind.TRANSFER,
            transferId,
            transactionTime,
            moneyPocket: { id: from.id },
          }),
        );
        const incoming = await manager.save(
          manager.create(Transaction, {
            amount: receivedAmount,
            currency: to.currency,
            name: note || `Transfer from ${from.name}`,
            vendorName: '',
            kind: TransactionKind.TRANSFER,
            transferId,
            transactionTime,
            moneyPocket: { id: to.id },
          }),
        );
        await adjustPocketBalance(manager, from.id, -dto.amount);
        await adjustPocketBalance(manager, to.id, receivedAmount);

        return { transferId, outgoing, incoming };
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while creating transfer',
      );
    }
  }

  /** Deletes both legs and reverses their effect on the balances. */
  async deleteTransfer(userId: string, transferId: string) {
    let legs: Transaction[];
    try {
      legs = await this.transactionRepository.find({
        where: { transferId, moneyPocket: { user: { id: userId } } },
        relations: ['moneyPocket'],
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving transfer',
      );
    }
    if (legs.length === 0) {
      throw new NotFoundException('Transfer not found');
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        for (const leg of legs) {
          await adjustPocketBalance(manager, leg.moneyPocket.id, -leg.amount);
        }
        return await manager.softRemove(legs);
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Failed to delete transfer',
      );
    }
  }
}
