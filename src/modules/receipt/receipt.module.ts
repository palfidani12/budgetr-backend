import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import Anthropic from '@anthropic-ai/sdk';
import { Receipt } from 'src/database/typeorm-entities/receipt.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { CategoryModule } from 'src/modules/category/category.module';
import { ReceiptController } from './receipt.controller';
import { ReceiptService } from './receipt.service';
import {
  ANTHROPIC_CLIENT,
  ReceiptScannerService,
} from './receipt-scanner.service';

@Module({
  imports: [TypeOrmModule.forFeature([Receipt, User]), CategoryModule],
  controllers: [ReceiptController],
  providers: [
    {
      provide: ANTHROPIC_CLIENT,
      inject: [ConfigService],
      // Without a key the rest of the app still runs; scanning returns 503
      useFactory: (config: ConfigService) => {
        const apiKey = config.get<string>('ANTHROPIC_API_KEY');
        return apiKey ? new Anthropic({ apiKey }) : null;
      },
    },
    ReceiptScannerService,
    ReceiptService,
  ],
  exports: [ReceiptService],
})
export class ReceiptModule {}
