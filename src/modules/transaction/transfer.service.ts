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
import { ExchangeRateService } from 'src/modules/exchange-rate/exchange-rate.service';
import { TransferPairDto } from './dto/link-transfers.dto';
import { matchTransfers } from './transfer-matching';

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
    private exchangeRateService: ExchangeRateService,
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

  /**
   * Transactions that can become one side of a transfer: regular ones, and
   * lone transfer sides (marked as a transfer on import before the other
   * account's statement was in budgetr).
   */
  private async linkable(userId: string, ids?: string[]) {
    const mine = { moneyPocket: { user: { id: userId } } };
    const [regular, transfers] = await Promise.all([
      this.transactionRepository.find({
        where: {
          ...mine,
          kind: TransactionKind.REGULAR,
          ...(ids ? { id: In(ids) } : {}),
        },
        relations: ['moneyPocket'],
      }),
      this.transactionRepository.find({
        where: { ...mine, kind: TransactionKind.TRANSFER },
        relations: ['moneyPocket'],
      }),
    ]);
    const sides = new Map<string, number>();
    for (const t of transfers) {
      if (t.transferId) {
        sides.set(t.transferId, (sides.get(t.transferId) ?? 0) + 1);
      }
    }
    const lone = transfers.filter(
      (t) =>
        t.transferId &&
        sides.get(t.transferId) === 1 &&
        (!ids || ids.includes(t.id)),
    );
    return [...regular, ...lone];
  }

  /**
   * Pairs of the user's transactions that look like one transfer: see
   * matchTransfers. Different currencies are compared at that day's ECB rate.
   */
  async suggestTransfers(userId: string) {
    const transactions = await this.linkable(userId);
    const dayOf = (time: Date | string) =>
      new Date(time).toISOString().slice(0, 10);
    // Each pair is checked at the exchange rate of its own day
    const ratesOn = await this.exchangeRateService.ratesForDays(
      transactions.map((t) => dayOf(t.transactionTime)),
    );
    const latest = ratesOn(new Date().toISOString().slice(0, 10));
    const pairs = matchTransfers(
      transactions.map((t) => ({
        id: t.id,
        pocketId: t.moneyPocket.id,
        currency: t.moneyPocket.currency,
        amount: t.amount,
        time: new Date(t.transactionTime),
      })),
      (amount, from, to, day) => {
        if (from === to) return amount;
        const rates = ratesOn(dayOf(day));
        return rates
          ? this.exchangeRateService.convert(amount, from, to, rates)
          : null;
      },
    );
    return {
      ratesDate: latest?.date ?? null,
      pairs: pairs.map((pair) => ({
        outgoingId: pair.outgoing.id,
        incomingId: pair.incoming.id,
      })),
    };
  }

  /**
   * Turns pairs of existing regular transactions into transfers, all or
   * nothing. Amounts don't change, so balances stay as they are; categories
   * are cleared because transfers have none.
   */
  async linkTransfers(userId: string, pairs: TransferPairDto[]) {
    const ids = pairs.flatMap((pair) => [pair.outgoingId, pair.incomingId]);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'A transaction can only be in one transfer',
      );
    }
    const found = await this.linkable(userId, ids);
    const byId = new Map(found.map((t) => [t.id, t]));
    for (const pair of pairs) {
      const out = byId.get(pair.outgoingId);
      const into = byId.get(pair.incomingId);
      if (!out || !into) {
        throw new NotFoundException(
          'Some of these transactions were not found, or are already transfers',
        );
      }
      if (out.amount >= 0 || into.amount <= 0) {
        throw new BadRequestException(
          'A transfer needs money out of one account and money into another',
        );
      }
      if (out.moneyPocket.id === into.moneyPocket.id) {
        throw new BadRequestException(
          'Both sides of a transfer are in the same account',
        );
      }
    }

    await this.dataSource.transaction(async (manager) => {
      for (const pair of pairs) {
        await manager.update(
          Transaction,
          { id: In([pair.outgoingId, pair.incomingId]) },
          {
            kind: TransactionKind.TRANSFER,
            transferId: randomUUID(),
            category: null,
          },
        );
      }
    });
    return { linked: pairs.length };
  }

  /**
   * Turns a transfer back into two regular transactions, e.g. after linking
   * the wrong pair. Balances stay as they are.
   */
  async unlinkTransfer(userId: string, transferId: string) {
    const legs = await this.transactionRepository.find({
      where: { transferId, moneyPocket: { user: { id: userId } } },
      select: { id: true },
    });
    if (legs.length === 0) {
      throw new NotFoundException('Transfer not found');
    }
    await this.transactionRepository.update(
      { id: In(legs.map((leg) => leg.id)) },
      { kind: TransactionKind.REGULAR, transferId: null },
    );
    return { unlinked: legs.length };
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
