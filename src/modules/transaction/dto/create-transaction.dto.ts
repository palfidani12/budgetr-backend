import {
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateTransactionDto {
  /** Negative for spending, positive for income. */
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  readonly amount: number;

  @IsString()
  @IsNotEmpty()
  readonly transactionName: string;

  @IsOptional()
  @IsString()
  readonly vendorName?: string;

  @IsISO8601()
  readonly transactionTime: string;

  @IsUUID()
  readonly moneyPocketId: string;

  /** Omit or send null for uncategorized. */
  @IsOptional()
  @IsUUID()
  readonly categoryId?: string | null;

  /** A scanned receipt to attach (from POST /receipts/scan). */
  @IsOptional()
  @IsUUID()
  readonly receiptId?: string;
}
