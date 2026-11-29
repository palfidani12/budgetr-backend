import { PartialType } from '@nestjs/mapped-types';
import { CreateCategoryDto } from './create-category.dto';

/** Send parentId: null to turn a subcategory into a top-level category. */
export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {}
