import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TransactionCategory } from 'src/database/typeorm-entities/transaction-category.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { ExchangeRateModule } from 'src/modules/exchange-rate/exchange-rate.module';
import { CategoryController } from './category.controller';
import { CategoryService } from './category.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([TransactionCategory, Transaction, User]),
    ExchangeRateModule,
  ],
  controllers: [CategoryController],
  providers: [CategoryService],
  exports: [CategoryService],
})
export class CategoryModule {}
