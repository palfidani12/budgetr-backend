import { Base } from './base.entity';
import { MoneyColumn } from '../money-column';
import { Column, Entity, ManyToOne, OneToMany } from 'typeorm';
import { User } from './user.entity';
import { Transaction } from './transaction.entity';
import { RecurringTransaction } from './recurring-transaction.entity';
import { PocketType } from '../enums/pocket-type.enum';

@Entity()
export class MoneyPocket extends Base {
  @MoneyColumn()
  balance: number;

  @Column()
  currency: string;

  @Column()
  name: string;

  @Column({ type: 'varchar', default: PocketType.CHECKING })
  type: PocketType;

  @Column({ nullable: true })
  iconUrl: string;

  /** Optional heading the Overview groups accounts under, e.g. a bank's name. */
  @Column({ type: 'varchar', nullable: true })
  groupName: string | null;

  /** Order on the Overview, from 0; set by dragging accounts around. */
  @Column({ type: 'int', default: 0 })
  position: number;

  /** Credit cards: the most that can be owed. */
  @MoneyColumn({ nullable: true })
  creditLimit: number | null;

  /** Savings: the balance being saved towards. */
  @MoneyColumn({ nullable: true })
  goalAmount: number | null;

  /** Savings: when the goal should be reached (YYYY-MM-DD). */
  @Column({ type: 'date', nullable: true })
  goalDeadline: string | null;

  /** Loans: the amount originally borrowed, to show how much is paid off. */
  @MoneyColumn({ nullable: true })
  loanAmount: number | null;

  @ManyToOne(() => User, (user) => user.moneyPockets)
  user: User;

  @OneToMany(() => Transaction, (transaction) => transaction.moneyPocket)
  transactions: Transaction[];

  @OneToMany(
    () => RecurringTransaction,
    (recurringTransaction) => recurringTransaction.moneyPocket,
  )
  recurringTransactions: RecurringTransaction[];
}
