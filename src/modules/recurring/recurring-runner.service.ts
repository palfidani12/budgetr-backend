import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, LessThanOrEqual } from 'typeorm';
import { RecurringTransaction } from 'src/database/typeorm-entities/recurring-transaction.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { adjustPocketBalance } from 'src/modules/transaction/pocket-balance';
import { occurrenceDate, todayUtc } from './recurrence';

/** Stops a schedule created far in the past from creating years of transactions at once. */
export const MAX_CATCH_UP = 366;

/**
 * Creates the transactions of recurring schedules when they fall due. Runs
 * at startup (to catch up after downtime) and every hour. Each schedule is
 * locked while it's processed, so overlapping runs can't create duplicates.
 */
@Injectable()
export class RecurringRunnerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RecurringRunnerService.name);

  constructor(@InjectDataSource() private dataSource: DataSource) {}

  onApplicationBootstrap() {
    // Don't hold up startup; failures are logged
    this.processDue().catch((error: unknown) =>
      this.logger.error(`Startup run failed: ${String(error)}`),
    );
  }

  @Cron(CronExpression.EVERY_HOUR)
  async processDue(today = todayUtc()) {
    const due = await this.dataSource.getRepository(RecurringTransaction).find({
      select: { id: true },
      where: { active: true, nextRunDate: LessThanOrEqual(today) },
    });
    let created = 0;
    for (const { id } of due) {
      try {
        created += await this.processOne(id, today);
      } catch (error) {
        this.logger.error(`Recurring ${id} failed: ${String(error)}`);
      }
    }
    if (created > 0) {
      this.logger.log(`Created ${created} recurring transaction(s)`);
    }
    return created;
  }

  /** Creates every due occurrence of one schedule. Returns how many. */
  processOne(id: string, today = todayUtc()): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      // FOR UPDATE can't apply to outer joins, so lock the row alone first
      const locked = await manager
        .getRepository(RecurringTransaction)
        .createQueryBuilder('r')
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .where('r.id = :id', { id })
        .getOne();
      if (!locked || !locked.active || !locked.nextRunDate) {
        return 0;
      }
      const schedule = await manager.findOne(RecurringTransaction, {
        where: { id },
        relations: ['moneyPocket', 'category'],
      });
      if (!schedule?.moneyPocket) {
        // The account was deleted; nothing to pay from any more
        await manager.update(RecurringTransaction, { id }, { active: false });
        return 0;
      }

      let created = 0;
      while (
        schedule.nextRunDate &&
        schedule.nextRunDate <= today &&
        created < MAX_CATCH_UP
      ) {
        await this.createOccurrence(manager, schedule, schedule.nextRunDate);
        created += 1;
        schedule.occurrencesCreated += 1;
        const next = occurrenceDate(
          schedule.startDate,
          schedule.frequency,
          schedule.interval,
          schedule.occurrencesCreated,
        );
        schedule.nextRunDate =
          schedule.endDate && next > schedule.endDate ? null : next;
      }

      await manager.update(
        RecurringTransaction,
        { id },
        {
          occurrencesCreated: schedule.occurrencesCreated,
          nextRunDate: schedule.nextRunDate,
        },
      );
      return created;
    });
  }

  private async createOccurrence(
    manager: EntityManager,
    schedule: RecurringTransaction,
    date: string,
  ) {
    await manager.save(
      manager.create(Transaction, {
        amount: schedule.amount,
        currency: schedule.moneyPocket.currency,
        name: schedule.name,
        vendorName: schedule.vendorName,
        kind: TransactionKind.REGULAR,
        // Midday UTC keeps the date the same in every time zone within ±12h
        transactionTime: `${date}T12:00:00.000Z`,
        moneyPocket: { id: schedule.moneyPocket.id } as MoneyPocket,
        category: schedule.category ? { id: schedule.category.id } : null,
        recurringTransaction: { id: schedule.id },
      }),
    );
    await adjustPocketBalance(
      manager,
      schedule.moneyPocket.id,
      schedule.amount,
    );
  }
}
