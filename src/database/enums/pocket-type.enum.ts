/**
 * What kind of account a money pocket is.
 *
 * Balances are signed the same way for every type: money you have is
 * positive, money you owe is negative. A credit card with €120 spent on it
 * has a balance of -120, a loan with €9,500 left has -9500. That way net worth
 * is simply the sum of all balances.
 */
export enum PocketType {
  CHECKING = 'checking',
  SAVINGS = 'savings',
  CASH = 'cash',
  CREDIT_CARD = 'creditCard',
  LOAN = 'loan',
  INVESTMENT = 'investment',
}

/** Pocket types whose balance is normally money owed (zero or negative). */
export const LIABILITY_POCKET_TYPES: readonly PocketType[] = [
  PocketType.CREDIT_CARD,
  PocketType.LOAN,
];
