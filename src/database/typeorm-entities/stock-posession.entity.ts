import { Base } from './base.entity';
import { QuantityColumn } from '../money-column';
import { Column, Entity, ManyToOne } from 'typeorm';
import { User } from './user.entity';

@Entity()
export class StockPosession extends Base {
  @QuantityColumn()
  amount: number;

  @Column()
  stockName: string;

  @Column()
  stockSymbol: string;

  @QuantityColumn()
  buyPrice: number;

  @Column()
  buyTime: string;

  @QuantityColumn({ nullable: true })
  sellPrice: number;

  @Column({ nullable: true })
  sellTime: string;

  @ManyToOne(() => User, (user) => user.stockPosessions)
  user: User;
}
