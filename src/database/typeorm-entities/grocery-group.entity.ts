import { Base } from './base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { User } from './user.entity';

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

  @Index()
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user: User;
}
