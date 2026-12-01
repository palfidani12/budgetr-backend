import {
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type { ImportRuleAction } from 'src/database/typeorm-entities/import-rule.entity';

export class CreateImportRuleDto {
  /** Matched case-insensitively anywhere in a statement line. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly pattern: string;

  @IsIn(['category', 'transfer'])
  readonly action: ImportRuleAction;

  /** Required for action 'category'. */
  @ValidateIf((dto: CreateImportRuleDto) => dto.action === 'category')
  @IsUUID()
  readonly categoryId?: string;
}
