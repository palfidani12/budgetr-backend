import { PartialType, PickType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateRecurringDto } from './create-recurring.dto';

/**
 * Changes apply to future transactions only. To change the schedule itself
 * (start, frequency, account), delete it and create a new one.
 */
export class UpdateRecurringDto extends PartialType(
  PickType(CreateRecurringDto, [
    'amount',
    'name',
    'vendorName',
    'categoryId',
    'endDate',
  ] as const),
) {
  /** false pauses the schedule. */
  @IsOptional()
  @IsBoolean()
  readonly active?: boolean;
}
