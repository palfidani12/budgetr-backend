import { Base } from './base.entity';
import { MoneyColumn } from '../money-column';
import { Column, Entity, Index, ManyToOne, OneToOne } from 'typeorm';
import { MoneyPocket } from './money-pocket.entity';
import { TransactionCategory } from './transaction-category.entity';
import { TransactionKind } from '../enums/transaction-kind.enum';
import { Receipt } from './receipt.entity';
import { RecurringTransaction } from './recurring-transaction.entity';

@Entity()
export class Transaction extends Base {
  @MoneyColumn()
  amount: number;

  @Column()
  currency: string;

  @Column()
  name: string;

  @Column({ default: '' })
  vendorName: string;

  @Column({ type: 'timestamptz' })
  transactionTime: string;

  @Column({ type: 'varchar', default: TransactionKind.REGULAR })
  kind: TransactionKind;

  /** Shared by both legs of a transfer; null for everything else. */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  transferId: string | null;

  @ManyToOne(() => MoneyPocket, (moneyPocket) => moneyPocket.transactions)
  moneyPocket: MoneyPocket;

  /** null = uncategorized. */
  @Index()
  @ManyToOne(() => TransactionCategory, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  category: TransactionCategory | null;

  /** The scanned receipt this transaction was created from, if any. */
  @OneToOne(() => Receipt, (receipt) => receipt.transaction)
  receipt?: Receipt | null;

  /** The schedule that created this transaction, if any. */
  @ManyToOne(() => RecurringTransaction, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  recurringTransaction?: RecurringTransaction | null;
}
