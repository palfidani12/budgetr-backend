import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecurringTransaction } from 'src/database/typeorm-entities/recurring-transaction.entity';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { CategoryModule } from 'src/modules/category/category.module';
import { RecurringController } from './recurring.controller';
import { RecurringService } from './recurring.service';
import { RecurringRunnerService } from './recurring-runner.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([RecurringTransaction, MoneyPocket]),
    CategoryModule,
  ],
  controllers: [RecurringController],
  providers: [RecurringService, RecurringRunnerService],
})
export class RecurringModule {}
