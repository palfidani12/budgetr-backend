import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';
import { RecurrenceFrequency } from 'src/database/enums/recurrence-frequency.enum';

export class CreateRecurringDto {
  @IsUUID()
  readonly moneyPocketId: string;

  /** Negative for spending (rent), positive for income (salary). */
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @NotEquals(0)
  readonly amount: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  readonly name: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  readonly vendorName?: string;

  @IsOptional()
  @IsUUID()
  readonly categoryId?: string | null;

  /** Date of the first transaction, YYYY-MM-DD. Past dates are filled in. */
  @IsISO8601({ strict: true })
  readonly startDate: string;

  /** Optional last date, YYYY-MM-DD. */
  @IsOptional()
  @IsISO8601({ strict: true })
  readonly endDate?: string | null;

  @IsEnum(RecurrenceFrequency)
  readonly frequency: RecurrenceFrequency;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  readonly interval?: number;
}
