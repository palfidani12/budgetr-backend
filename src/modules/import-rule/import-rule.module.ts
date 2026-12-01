import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ImportRule } from 'src/database/typeorm-entities/import-rule.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { CategoryModule } from 'src/modules/category/category.module';
import { ImportRuleController } from './import-rule.controller';
import { ImportRuleService } from './import-rule.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ImportRule, Transaction]),
    CategoryModule,
  ],
  controllers: [ImportRuleController],
  providers: [ImportRuleService],
})
export class ImportRuleModule {}
