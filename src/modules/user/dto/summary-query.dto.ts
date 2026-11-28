import { IsISO8601 } from 'class-validator';

export class SummaryQueryDto {
  @IsISO8601()
  readonly from: string;

  @IsISO8601()
  readonly to: string;
}
