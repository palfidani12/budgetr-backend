import { Base } from './base.entity';
import { MoneyColumn } from '../money-column';
import { Column, Entity, JoinTable, ManyToMany, ManyToOne } from 'typeorm';
import { MoneyPocket } from './money-pocket.entity';
import { TransactionCategory } from './transaction-category.entity';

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

  @ManyToOne(() => MoneyPocket, (moneyPocket) => moneyPocket.transactions)
  moneyPocket: MoneyPocket;

  @ManyToMany(() => TransactionCategory)
  @JoinTable()
  categories: TransactionCategory[];
}
