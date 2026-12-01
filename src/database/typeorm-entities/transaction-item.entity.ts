import { Base } from './base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { MoneyColumn, QuantityColumn } from '../money-column';
import { Transaction } from './transaction.entity';
import { GroceryGroup } from './grocery-group.entity';

/**
 * One line of a shopping trip (milk 1.29, chicken 6.49). The transaction
 * keeps the full amount; items only say what it was spent on.
 */
@Entity()
export class TransactionItem extends Base {
  @Index()
  @ManyToOne(() => Transaction, { nullable: false, onDelete: 'CASCADE' })
  transaction: Transaction;

  @Column()
  description: string;

  @QuantityColumn({ nullable: true })
  quantity: number | null;

  /** What was paid for the line, positive; negative for a discount line. */
  @MoneyColumn()
  amount: number;

  /** null = not grouped yet. */
  @Index()
  @ManyToOne(() => GroceryGroup, { nullable: true, onDelete: 'SET NULL' })
  group: GroceryGroup | null;

  /** Order on the receipt. */
  @Column({ default: 0 })
  position: number;
}
