import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecurringTransaction } from 'src/database/typeorm-entities/recurring-transaction.entity';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { CategoryModule } from 'src/modules/category/category.module';
import { RecurringController } from './recurring.controller';
import { RecurringService } from './recurring.service';
import { RecurringRunnerService } from './recurring-runner.service';
import { RecurringSuggestionService } from './recurring-suggestion.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([RecurringTransaction, MoneyPocket, Transaction]),
    CategoryModule,
  ],
  controllers: [RecurringController],
  providers: [
    RecurringService,
    RecurringRunnerService,
    RecurringSuggestionService,
  ],
})
export class RecurringModule {}
