import {
  IsBoolean,
  IsEnum,
  IsHexColor,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CategoryKind } from 'src/database/enums/category-kind.enum';

export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  readonly name: string;

  /** An emoji. */
  @IsOptional()
  @IsString()
  @MaxLength(16)
  readonly icon?: string;

  /** #rrggbb. Subcategories default to their parent's color. */
  @IsOptional()
  @IsHexColor()
  readonly color?: string;

  /** Ignored for subcategories, which always take their parent's kind. */
  @IsOptional()
  @IsEnum(CategoryKind)
  readonly kind?: CategoryKind;

  /** Spending here shows on the Groceries tab, item by item. */
  @IsOptional()
  @IsBoolean()
  readonly tracksItems?: boolean;

  /** Makes this a subcategory. The parent must be a top-level category. */
  @IsOptional()
  @IsUUID()
  readonly parentId?: string | null;
}
