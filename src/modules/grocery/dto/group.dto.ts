import { PartialType } from '@nestjs/mapped-types';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateGroupDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  readonly name: string;

  /** An emoji. */
  @IsOptional()
  @IsString()
  @MaxLength(16)
  readonly icon?: string;

  /** Most to spend in a month, in the base currency. Send null to remove it. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @IsPositive()
  readonly monthlyBudget?: number | null;
}

export class UpdateGroupDto extends PartialType(CreateGroupDto) {}
