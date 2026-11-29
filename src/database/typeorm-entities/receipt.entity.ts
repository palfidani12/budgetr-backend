import { Base } from './base.entity';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
} from 'typeorm';
import { User } from './user.entity';
import { Transaction } from './transaction.entity';

/** What the model read off a receipt, as returned to the client for review. */
export type ReceiptExtraction = {
  isReceipt: boolean;
  merchantName: string | null;
  /** YYYY-MM-DD or YYYY-MM-DDTHH:mm, as printed (no timezone). */
  purchasedAt: string | null;
  currency: string | null;
  total: number | null;
  subtotal: number | null;
  tax: number | null;
  tip: number | null;
  paymentMethod: string | null;
  lineItems: {
    description: string;
    quantity: number | null;
    unitPrice: number | null;
    totalPrice: number | null;
  }[];
  suggestedCategoryId: string | null;
  warnings: string[];
};

/**
 * A scanned receipt photo. It's created when the photo is scanned, then
 * attached to the transaction the user saves from it. Receipts that never get
 * a transaction (the user cancelled) stay unattached.
 */
@Entity()
export class Receipt extends Base {
  @Index()
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user: User;

  @OneToOne(() => Transaction, (transaction) => transaction.receipt, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn()
  transaction: Transaction | null;

  @Column()
  mimeType: string;

  /** The (already downscaled) photo. Not loaded unless selected explicitly. */
  @Column({ type: 'bytea', select: false })
  image: Buffer;

  @Column({ type: 'jsonb' })
  extraction: ReceiptExtraction;

  /** Which model read it, for debugging extraction quality later. */
  @Column()
  model: string;
}
