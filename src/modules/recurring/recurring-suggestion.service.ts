import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { RecurringTransaction } from 'src/database/typeorm-entities/recurring-transaction.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { detectRecurring, merchantKey } from './recurring-detection';
import { todayUtc } from './recurrence';

/** How far back to look for repeating payments. */
const LOOKBACK_DAYS = 400;

/** Repeating payments in the user's history that have no schedule yet. */
@Injectable()
export class RecurringSuggestionService {
  constructor(
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectRepository(RecurringTransaction)
    private recurringRepository: Repository<RecurringTransaction>,
  ) {}

  async suggest(userId: string) {
    const today = todayUtc();
    const since = new Date(
      Date.now() - LOOKBACK_DAYS * 86_400_000,
    ).toISOString();
    const [transactions, schedules] = await Promise.all([
      this.transactionRepository.find({
        where: {
          kind: TransactionKind.REGULAR,
          transactionTime: MoreThanOrEqual(since),
          moneyPocket: { user: { id: userId } },
        },
        relations: ['moneyPocket', 'category'],
      }),
      this.recurringRepository.find({
        where: { moneyPocket: { user: { id: userId } } },
        relations: ['moneyPocket'],
      }),
    ]);

    // Anything already on a schedule for the same account (paused ones too) isn't suggested again
    const scheduled = new Set(
      schedules.map(
        (s) => `${s.moneyPocket.id}|${merchantKey(s.vendorName || s.name)}`,
      ),
    );
    return detectRecurring(
      transactions.map((t) => ({
        pocketId: t.moneyPocket.id,
        name: t.name,
        vendorName: t.vendorName,
        amount: t.amount,
        currency: t.currency,
        day: new Date(t.transactionTime).toISOString().slice(0, 10),
        categoryId: t.category?.id ?? null,
      })),
      today,
    ).filter(
      (s) =>
        !scheduled.has(
          `${s.moneyPocketId}|${merchantKey(s.vendorName || s.name)}`,
        ),
    );
  }
}
