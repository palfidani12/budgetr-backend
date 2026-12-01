import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ValidateNested } from 'class-validator';
import { CreateTransactionDto } from './create-transaction.dto';

/** Several transactions saved together, all or nothing. */
export class CreateTransactionsDto {
  @ValidateNested({ each: true })
  @Type(() => CreateTransactionDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  readonly transactions: CreateTransactionDto[];
}
