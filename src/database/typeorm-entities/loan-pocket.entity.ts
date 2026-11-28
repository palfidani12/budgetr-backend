import { Base } from './base.entity';
import { MoneyColumn } from '../money-column';
import { Column, Entity, ManyToOne } from 'typeorm';
import { User } from './user.entity';

@Entity()
export class LoanPocket extends Base {
  @MoneyColumn()
  balance: number;

  @Column()
  currency: string;

  @Column()
  name: string;

  @Column()
  type: string;

  @Column({ nullable: true })
  iconUrl: string;

  @MoneyColumn()
  totalLoanAmount: number;

  @ManyToOne(() => User, (user) => user.loanPockets)
  user: User;
}
