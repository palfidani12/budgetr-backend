import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GroceryGroup } from 'src/database/typeorm-entities/grocery-group.entity';
import { TransactionItem } from 'src/database/typeorm-entities/transaction-item.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { AiModule } from 'src/modules/ai/ai.module';
import { ExchangeRateModule } from 'src/modules/exchange-rate/exchange-rate.module';
import { GroceryController } from './grocery.controller';
import { GroceryService } from './grocery.service';
import { ItemGrouperService } from './item-grouper.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GroceryGroup,
      TransactionItem,
      Transaction,
      User,
    ]),
    AiModule,
    ExchangeRateModule,
  ],
  controllers: [GroceryController],
  providers: [GroceryService, ItemGrouperService],
  exports: [GroceryService, ItemGrouperService],
})
export class GroceryModule {}
