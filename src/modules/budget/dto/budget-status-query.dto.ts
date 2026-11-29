import { IsISO8601 } from 'class-validator';

/** The month to check, as a range in the user's own time zone. */
export class BudgetStatusQueryDto {
  @IsISO8601()
  readonly from: string;

  @IsISO8601()
  readonly to: string;
}
