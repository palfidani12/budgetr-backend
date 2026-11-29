import {
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class CreateBudgetDto {
  /** A spending category; a top-level one covers its subcategories. */
  @IsUUID()
  readonly categoryId: string;

  /** Monthly limit in the user's base currency. */
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @IsPositive()
  readonly amount: number;

  /** Warn when spending reaches this percent of the limit. Default 80. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  readonly alertPercent?: number;
}
