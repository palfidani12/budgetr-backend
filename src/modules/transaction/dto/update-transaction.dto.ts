import {
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class UpdateTransactionDto {
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  readonly amount?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  readonly transactionName?: string;

  @IsOptional()
  @IsString()
  readonly vendorName?: string;

  @IsOptional()
  @IsISO8601()
  readonly transactionTime?: string;
}
