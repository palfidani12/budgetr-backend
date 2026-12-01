import { IsISO8601 } from 'class-validator';

/** A time range, e.g. one month: from inclusive, to exclusive. */
export class TripsQueryDto {
  @IsISO8601()
  readonly from: string;

  @IsISO8601()
  readonly to: string;
}
