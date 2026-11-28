export enum TransactionKind {
  /** Real income or spending. The only kind counted in income/spending summaries. */
  REGULAR = 'regular',
  /** One leg of a move between two of the user's own pockets. */
  TRANSFER = 'transfer',
  /** Recorded when the user corrects a pocket's balance by hand. */
  ADJUSTMENT = 'adjustment',
}
