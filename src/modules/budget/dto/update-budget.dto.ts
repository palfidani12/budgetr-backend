import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateBudgetDto } from './create-budget.dto';

/** To budget a different category, delete this budget and create another. */
export class UpdateBudgetDto extends PartialType(
  OmitType(CreateBudgetDto, ['categoryId'] as const),
) {}
