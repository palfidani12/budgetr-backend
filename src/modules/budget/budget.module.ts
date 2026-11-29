import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Budget } from 'src/database/typeorm-entities/budget.entity';
import { CategoryModule } from 'src/modules/category/category.module';
import { BudgetController } from './budget.controller';
import { BudgetService } from './budget.service';

@Module({
  imports: [TypeOrmModule.forFeature([Budget]), CategoryModule],
  controllers: [BudgetController],
  providers: [BudgetService],
})
export class BudgetModule {}
