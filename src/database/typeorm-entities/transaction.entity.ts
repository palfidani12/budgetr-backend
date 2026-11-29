import { Base } from './base.entity';
import { MoneyColumn } from '../money-column';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { MoneyPocket } from './money-pocket.entity';
import { TransactionCategory } from './transaction-category.entity';
import { TransactionKind } from '../enums/transaction-kind.enum';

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
}
