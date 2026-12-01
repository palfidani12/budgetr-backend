import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class CategoryUpdateDto {
  @IsUUID()
  readonly transactionId: string;

  @IsUUID()
  readonly categoryId: string;
}

/** Categories for existing transactions, e.g. ones imported without one. */
export class SetCategoriesDto {
  @ValidateNested({ each: true })
  @Type(() => CategoryUpdateDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  readonly updates: CategoryUpdateDto[];
}
