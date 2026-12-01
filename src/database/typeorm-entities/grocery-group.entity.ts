import { Base } from './base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { User } from './user.entity';
import { MoneyColumn } from '../money-column';

/**
 * What kind of thing a shopping item is (Sodas, Pasta & Rice, Dairy...), for
 * the Groceries tab. Separate from categories: a whole shopping trip has a
 * category, each item on it has a group.
 */
@Entity()
export class GroceryGroup extends Base {
  @Column()
  name: string;

  /** An emoji. */
  @Column({ default: '🛒' })
  icon: string;

  /** Most to spend on the group in a month, in the user's base currency. */
  @MoneyColumn({ nullable: true })
  monthlyBudget: number | null;

  @Index()
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user: User;
}
