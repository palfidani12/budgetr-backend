import { Base } from './base.entity';
import { Column, Entity, OneToMany } from 'typeorm';
import { StockPosession } from './stock-posession.entity';
import { CryptoPosession } from './crypto-posession.entity';
import { MoneyPocket } from './money-pocket.entity';

@Entity()
export class User extends Base {
  @Column({ nullable: true })
  nickName: string;

  @Column()
  firstName: string;

  @Column()
  lastName: string;

  @Column()
  email: string;

  @Column({ select: false })
  password: string;

  @Column()
  country: string;

  /** Currency that totals across pockets (net worth) are converted to. */
  @Column({ length: 3, default: 'EUR' })
  baseCurrency: string;

  @OneToMany(() => StockPosession, (stockPosession) => stockPosession.user)
  stockPosessions: StockPosession[];

  @OneToMany(() => CryptoPosession, (cryptoPosession) => cryptoPosession.user)
  cryptoPosessions: CryptoPosession[];

  @OneToMany(() => MoneyPocket, (moneyPocket) => moneyPocket.user)
  moneyPockets: MoneyPocket[];
}
