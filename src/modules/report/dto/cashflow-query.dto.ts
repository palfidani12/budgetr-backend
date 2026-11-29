import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class CashflowQueryDto {
  /** How many months back, including the current one. Default 6. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(36)
  readonly months?: number;

  /** IANA time zone the months are counted in, e.g. Europe/Budapest. Default UTC. */
  @IsOptional()
  @IsString()
  readonly timeZone?: string;
}
