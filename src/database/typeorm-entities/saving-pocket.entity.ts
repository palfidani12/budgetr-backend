import { Base } from './base.entity';
import { MoneyColumn } from '../money-column';
import { Column, Entity, ManyToOne } from 'typeorm';
import { User } from './user.entity';

@Entity()
export class SavingPocket extends Base {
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

  @MoneyColumn()
  goalBalance: number;

  @Column()
  goalSetDeadline: string;

  @ManyToOne(() => User, (user) => user.savingPockets)
  user: User;
}
