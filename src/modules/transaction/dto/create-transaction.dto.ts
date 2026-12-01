import {
  IsBoolean,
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

  /**
   * Money moving to or from an account that isn't in budgetr (a top-up from
   * another bank, say): saved as one side of a transfer, so it counts as
   * neither spending nor income. Its category is ignored.
   */
  @IsOptional()
  @IsBoolean()
  readonly asTransfer?: boolean;

  /** A scanned receipt to attach (from POST /receipts/scan). */
  @IsOptional()
  @IsUUID()
  readonly receiptId?: string;
}
