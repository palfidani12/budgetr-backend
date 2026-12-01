import { Base } from './base.entity';
import { Column, Entity, Index, ManyToOne, OneToMany } from 'typeorm';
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
    /** Suggested per item, so a receipt can be split. Missing on older scans. */
    categoryId?: string | null;
  }[];
  suggestedCategoryId: string | null;
  warnings: string[];
};

/**
 * A scanned receipt photo. It's created when the photo is scanned, then
 * linked to the transaction(s) the user saves from it. Receipts that never get
 * a transaction (the user cancelled) stay unlinked.
 */
@Entity()
export class Receipt extends Base {
  @Index()
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user: User;

  /** Empty until the user saves; more than one when split across categories. */
  @OneToMany(() => Transaction, (transaction) => transaction.receipt)
  transactions: Transaction[];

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
