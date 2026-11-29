import { Base } from './base.entity';
import { MoneyColumn } from '../money-column';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { User } from './user.entity';
import { TransactionCategory } from './transaction-category.entity';

/**
 * A monthly spending limit for one category, in the user's base currency.
 * A budget on a top-level category covers its subcategories too.
 */
@Entity()
@Index(['user', 'category'], { unique: true, where: '"deletedAt" IS NULL' })
export class Budget extends Base {
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(() => TransactionCategory, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  category: TransactionCategory;

  @MoneyColumn()
  amount: number;

  /** Percent of the budget at which to warn, e.g. 80. */
  @Column({ type: 'int', default: 80 })
  alertPercent: number;
}
