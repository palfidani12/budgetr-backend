import { Base } from './base.entity';
import { MoneyColumn } from '../money-column';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { MoneyPocket } from './money-pocket.entity';
import { TransactionCategory } from './transaction-category.entity';
import { RecurrenceFrequency } from '../enums/recurrence-frequency.enum';

/**
 * A transaction that repeats on a schedule (rent, salary, subscriptions).
 * RecurringRunnerService creates the actual transactions when they're due.
 */
@Entity()
export class RecurringTransaction extends Base {
  /** Signed like a transaction: negative for spending. */
  @MoneyColumn()
  amount: number;

  @Column()
  name: string;

  @Column({ default: '' })
  vendorName: string;

  /** Always the pocket's currency. */
  @Column()
  currency: string;

  /** First occurrence, YYYY-MM-DD. Later ones are computed from it. */
  @Column({ type: 'date' })
  startDate: string;

  /** Last day an occurrence may fall on; null = no end. */
  @Column({ type: 'date', nullable: true })
  endDate: string | null;

  @Column({ type: 'varchar' })
  frequency: RecurrenceFrequency;

  /** Every `interval` days/weeks/months/years. */
  @Column({ type: 'int', default: 1 })
  interval: number;

  /** How many occurrences have been created so far. */
  @Column({ type: 'int', default: 0 })
  occurrencesCreated: number;

  /** Date of the next occurrence; null once the schedule has ended. */
  @Index()
  @Column({ type: 'date', nullable: true })
  nextRunDate: string | null;

  /** Paused schedules create nothing until resumed. */
  @Column({ default: true })
  active: boolean;

  @ManyToOne(
    () => MoneyPocket,
    (moneyPocket) => moneyPocket.recurringTransactions,
    { nullable: false },
  )
  moneyPocket: MoneyPocket;

  @ManyToOne(() => TransactionCategory, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  category: TransactionCategory | null;
}
