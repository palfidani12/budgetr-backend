import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ConfigModule } from '@nestjs/config';
import { UserModule } from './modules/user/user.module';
import { CryptoPosession } from './database/typeorm-entities/crypto-posession.entity';
import { LoanPocket } from './database/typeorm-entities/loan-pocket.entity';
import { MoneyPocket } from './database/typeorm-entities/money-pocket.entity';
import { RecurringTransaction } from './database/typeorm-entities/recurring-transaction.entity';
import { SavingPocket } from './database/typeorm-entities/saving-pocket.entity';
import { StockPosession } from './database/typeorm-entities/stock-posession.entity';
import { TransactionCategory } from './database/typeorm-entities/transaction-category.entity';
import { Transaction } from './database/typeorm-entities/transaction.entity';
import { User } from './database/typeorm-entities/user.entity';
import { TransactionModule } from './modules/transaction/transaction.module';
import { ScheduledTransactionsModule } from './modules/scheduled-transactions/scheduled-transactions.module';
import { MoneyPocketModule } from './modules/money-pocket/money-pocket.module';

@Module({
  imports: [
    ConfigModule.forRoot(), // Import .env
    // Import database connector
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DATABASE_HOST,
      port: parseInt(process.env.DATABASE_PORT ?? '8080'),
      username: process.env.DATABASE_USERNAME,
      password: process.env.DATABASE_PASSWORD,
      database: process.env.DATABASE_NAME,
      entities: [
        CryptoPosession,
        LoanPocket,
        MoneyPocket,
        RecurringTransaction,
        SavingPocket,
        StockPosession,
        TransactionCategory,
        Transaction,
        User,
      ],
      synchronize: true, // Should be false in production
    }),
    AuthModule,
    UserModule,
    TransactionModule,
    ScheduledTransactionsModule,
    MoneyPocketModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {
  constructor(private dataSource: DataSource) {}
}
