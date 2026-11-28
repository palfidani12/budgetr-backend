import { Module } from '@nestjs/common';
import { MoneyPocketService } from './money-pocket.service';
import { MoneyPocketController } from './money-pocket.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from 'src/database/typeorm-entities/user.entity';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { ExchangeRateModule } from 'src/modules/exchange-rate/exchange-rate.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([MoneyPocket, User, Transaction]),
    ExchangeRateModule,
  ],
  controllers: [MoneyPocketController],
  providers: [MoneyPocketService],
})
export class MoneyPocketModule {}
