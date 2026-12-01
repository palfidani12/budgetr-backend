import { PartialType } from '@nestjs/mapped-types';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateGroupDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  readonly name: string;

  /** An emoji. */
  @IsOptional()
  @IsString()
  @MaxLength(16)
  readonly icon?: string;
}

export class UpdateGroupDto extends PartialType(CreateGroupDto) {}
