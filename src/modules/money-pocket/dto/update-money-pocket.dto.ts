import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsNumber, IsOptional } from 'class-validator';
import { CreateMoneyPocketDto } from './create-money-pocket.dto';

/**
 * Every field is optional. Send `null` for creditLimit, goalAmount,
 * goalDeadline or loanAmount to clear it. The currency can't be changed, as
 * the pocket's transactions are recorded in it.
 */
export class UpdateMoneyPocketDto extends PartialType(
  OmitType(CreateMoneyPocketDto, ['startBalance', 'currency'] as const),
) {
  /**
   * Sets the balance to this value. The difference is recorded as an
   * adjustment transaction so the history still adds up.
   */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  readonly updatedBalance?: number;
}
