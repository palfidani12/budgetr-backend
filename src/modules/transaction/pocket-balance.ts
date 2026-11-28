import { EntityManager } from 'typeorm';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';

/**
 * A pocket's balance is the running total of its transactions, so every
 * create, amount change and delete must move the balance inside the same
 * database transaction. This runs `balance = balance + delta` in SQL, so
 * concurrent requests can't overwrite each other.
 */
export const adjustPocketBalance = async (
  manager: EntityManager,
  moneyPocketId: string,
  delta: number,
) => {
  if (delta === 0) {
    return;
  }
  await manager.increment(MoneyPocket, { id: moneyPocketId }, 'balance', delta);
};

/** Rounds to cents, avoiding floating point noise like 0.30000000000000004. */
export const roundMoney = (value: number) => Math.round(value * 100) / 100;
