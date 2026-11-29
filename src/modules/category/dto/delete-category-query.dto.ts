import { IsOptional, IsUUID } from 'class-validator';

export class DeleteCategoryQueryDto {
  /** Moves the deleted category's transactions here; otherwise they become uncategorized. */
  @IsOptional()
  @IsUUID()
  readonly replacementId?: string;
}
