import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsNumber,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class SuggestItemDto {
  @IsString()
  @MaxLength(200)
  readonly description: string;

  /** Negative for money out; tells spending and income categories apart. */
  @IsNumber()
  readonly amount: number;
}

/** Statement rows to find categories for, e.g. before an import. */
export class SuggestBulkDto {
  @ValidateNested({ each: true })
  @Type(() => SuggestItemDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  readonly items: SuggestItemDto[];
}
