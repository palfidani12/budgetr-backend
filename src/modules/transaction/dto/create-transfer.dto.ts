import {
  IsISO8601,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };

export class CreateTransferDto {
  @IsUUID()
  readonly fromPocketId: string;

  @IsUUID()
  readonly toPocketId: string;

  /** How much leaves the source pocket, in its currency. */
  @IsNumber(money)
  @IsPositive()
  readonly amount: number;

  /**
   * How much arrives in the destination pocket, in its currency. Required
   * when the two pockets use different currencies, ignored otherwise.
   */
  @IsOptional()
  @IsNumber(money)
  @IsPositive()
  readonly receivedAmount?: number;

  /** Defaults to now. */
  @IsOptional()
  @IsISO8601()
  readonly transactionTime?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  readonly note?: string;
}
