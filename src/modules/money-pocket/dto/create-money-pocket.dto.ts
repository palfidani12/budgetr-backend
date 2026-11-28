import {
  IsISO4217CurrencyCode,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateMoneyPocketDto {
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  readonly startBalance: number;

  @IsISO4217CurrencyCode()
  readonly currency: string;

  @IsString()
  @IsNotEmpty()
  readonly pocketName: string;

  // TODO (phase 2): validate against PocketType once pocket types are settled
  @IsString()
  @IsNotEmpty()
  readonly pocketType: string;

  @IsOptional()
  @IsString()
  readonly iconUrl?: string;
}
