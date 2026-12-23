import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class PocketPlaceDto {
  @IsUUID()
  readonly id: string;

  /** The group the account sits in after the move; null for none. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  readonly groupName?: string | null;
}

/** The user's accounts in their new order, each with its group. */
export class ReorderMoneyPocketsDto {
  @ValidateNested({ each: true })
  @Type(() => PocketPlaceDto)
  @ArrayMaxSize(500)
  readonly pockets: PocketPlaceDto[];
}
