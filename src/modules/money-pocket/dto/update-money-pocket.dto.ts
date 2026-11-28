import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class UpdateMoneyPocketDto {
  /**
   * Sets the balance to this value. The difference is recorded as a
   * "User adjustment" transaction so the history still adds up.
   */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  readonly updatedBalance?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  readonly pocketName?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  readonly pocketType?: string;

  @IsOptional()
  @IsString()
  readonly iconUrl?: string;
}
