import {
  IsEnum,
  IsISO4217CurrencyCode,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PocketType } from 'src/database/enums/pocket-type.enum';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };

export class CreateMoneyPocketDto {
  /** Signed: money owed on a credit card or loan is negative. */
  @IsNumber(money)
  readonly startBalance: number;

  @IsISO4217CurrencyCode()
  readonly currency: string;

  @IsString()
  @IsNotEmpty()
  readonly pocketName: string;

  @IsEnum(PocketType)
  readonly pocketType: PocketType;

  @IsOptional()
  @IsString()
  readonly iconUrl?: string;

  /** Heading to group the account under, e.g. a bank's name. Null clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  readonly groupName?: string | null;

  /** Only kept for credit cards. */
  @IsOptional()
  @IsNumber(money)
  @Min(0)
  readonly creditLimit?: number | null;

  /** Only kept for savings. */
  @IsOptional()
  @IsNumber(money)
  @Min(0)
  readonly goalAmount?: number | null;

  /** Only kept for savings. A date, e.g. 2027-06-30. */
  @IsOptional()
  @IsISO8601({ strict: true })
  readonly goalDeadline?: string | null;

  /** Only kept for loans: the amount originally borrowed. */
  @IsOptional()
  @IsNumber(money)
  @Min(0)
  readonly loanAmount?: number | null;
}
