import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class TransferPairDto {
  /** The money-out transaction. */
  @IsUUID()
  readonly outgoingId: string;

  /** The money-in transaction, in another pocket. */
  @IsUUID()
  readonly incomingId: string;
}

/** Existing regular transactions to turn into transfers, two at a time. */
export class LinkTransfersDto {
  @ValidateNested({ each: true })
  @Type(() => TransferPairDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  readonly pairs: TransferPairDto[];
}
