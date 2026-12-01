import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };

export class ItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  readonly description: string;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  readonly quantity?: number | null;

  /** Paid for the line; negative for a discount. */
  @IsNumber(money)
  readonly amount: number;

  /**
   * The item's group. Leave it out to have one picked (the group used before
   * for the same item, else the model's guess); send null for none.
   */
  @IsOptional()
  @IsUUID()
  readonly groupId?: string | null;
}

/** Replaces all items of a shopping trip. An empty list removes them. */
export class SaveItemsDto {
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  @ArrayMaxSize(300)
  readonly items: ItemDto[];
}
