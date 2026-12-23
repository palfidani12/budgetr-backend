import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Receipt } from 'src/database/typeorm-entities/receipt.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { AiModule } from 'src/modules/ai/ai.module';
import { CategoryModule } from 'src/modules/category/category.module';
import { GroceryModule } from 'src/modules/grocery/grocery.module';
import { ReceiptController } from './receipt.controller';
import { ReceiptService } from './receipt.service';
import { ReceiptScannerService } from './receipt-scanner.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Receipt, User]),
    AiModule,
    CategoryModule,
    GroceryModule,
  ],
  controllers: [ReceiptController],
  providers: [ReceiptScannerService, ReceiptService],
  exports: [ReceiptService],
})
export class ReceiptModule {}
