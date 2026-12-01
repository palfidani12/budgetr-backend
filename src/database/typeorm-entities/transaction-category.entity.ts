import { Base } from './base.entity';
import { Column, Entity, Index, ManyToOne, OneToMany } from 'typeorm';
import { User } from './user.entity';
import { CategoryKind } from '../enums/category-kind.enum';

/**
 * A user's own category. Categories are one level deep at most: a top-level
 * category (e.g. "Food & Dining") can have subcategories ("Groceries"), but
 * subcategories can't have their own.
 */
@Entity()
export class TransactionCategory extends Base {
  @Column()
  name: string;

  /** An emoji. */
  @Column({ default: '📦' })
  icon: string;

  /** #rrggbb */
  @Column({ length: 7, default: '#6b7280' })
  color: string;

  @Column({ type: 'varchar', default: CategoryKind.EXPENSE })
  kind: CategoryKind;

  /** Spending here shows on the Groceries tab, item by item. */
  @Column({ default: false })
  tracksItems: boolean;

  @Index()
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(
    () => TransactionCategory,
    (category) => category.childCategories,
    { nullable: true, onDelete: 'SET NULL' },
  )
  parentCategory: TransactionCategory | null;

  @OneToMany(() => TransactionCategory, (category) => category.parentCategory)
  childCategories: TransactionCategory[];
}
