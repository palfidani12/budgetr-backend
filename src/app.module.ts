import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ConfigModule } from '@nestjs/config';
import { buildTypeOrmOptions } from './database/typeorm.config';
import { UserModule } from './modules/user/user.module';
import { TransactionModule } from './modules/transaction/transaction.module';
import { ScheduledTransactionsModule } from './modules/scheduled-transactions/scheduled-transactions.module';
import { MoneyPocketModule } from './modules/money-pocket/money-pocket.module';
import { CategoryModule } from './modules/category/category.module';
import { ReceiptModule } from './modules/receipt/receipt.module';
import { JwtAuthGuard } from './modules/auth/jwt-auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }), // Import .env
    // Import database connector
    TypeOrmModule.forRoot({
      ...buildTypeOrmOptions(),
      // Apply pending migrations on startup
      migrationsRun: true,
    }),
    AuthModule,
    UserModule,
    TransactionModule,
    ScheduledTransactionsModule,
    MoneyPocketModule,
    CategoryModule,
    ReceiptModule,
  ],
  providers: [
    AppService,
    // Every route requires a valid access token unless marked @Public()
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {
  constructor(private dataSource: DataSource) {}
}
