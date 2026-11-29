import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { ExchangeRateModule } from 'src/modules/exchange-rate/exchange-rate.module';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';

@Module({
  imports: [TypeOrmModule.forFeature([Transaction, User]), ExchangeRateModule],
  controllers: [ReportController],
  providers: [ReportService],
})
export class ReportModule {}
