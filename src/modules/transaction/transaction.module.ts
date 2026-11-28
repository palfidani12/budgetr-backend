import { Module } from '@nestjs/common';
import { TransactionController } from './transaction.controller';
import { TransactionService } from './transaction.service';
import { TransferController } from './transfer.controller';
import { TransferService } from './transfer.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { TransactionCategory } from 'src/database/typeorm-entities/transaction-category.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transaction, MoneyPocket, TransactionCategory]),
  ],
  controllers: [TransactionController, TransferController],
  providers: [TransactionService, TransferService],
})
export class TransactionModule {}
