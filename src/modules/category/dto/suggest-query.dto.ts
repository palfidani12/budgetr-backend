import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SuggestCategoryQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  readonly vendorName: string;
}
