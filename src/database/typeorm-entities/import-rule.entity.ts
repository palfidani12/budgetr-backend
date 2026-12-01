import { Base } from './base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { User } from './user.entity';
import { TransactionCategory } from './transaction-category.entity';

export type ImportRuleAction = 'category' | 'transfer';

/**
 * "When a statement line contains <pattern>, file it under <category>" or
 * "...it's a transfer to or from an account outside budgetr". Applied to
 * statement imports, and on request to transactions already saved.
 */
@Entity()
export class ImportRule extends Base {
  @Index()
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user: User;

  /** Matched case-insensitively anywhere in the description. */
  @Column()
  pattern: string;

  @Column({ type: 'varchar' })
  action: ImportRuleAction;

  /** For action 'category'. A rule goes with its category when that is deleted. */
  @ManyToOne(() => TransactionCategory, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  category: TransactionCategory | null;
}
