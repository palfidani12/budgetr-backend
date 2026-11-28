import { Column, ColumnOptions, ValueTransformer } from 'typeorm';

/**
 * Postgres returns `numeric` values as strings so no precision is lost on the
 * way out. The amounts we store fit comfortably in a JS number, so convert at
 * the entity boundary and keep the API returning plain numbers.
 */
export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) =>
    value === null || value === undefined ? value : Number(value),
};

/** Money amount with 2 decimal places, e.g. 12.49. */
export const MoneyColumn = (options: ColumnOptions = {}) =>
  Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
    ...options,
  });

/** Asset quantity or unit price that needs more precision (crypto, stocks). */
export const QuantityColumn = (options: ColumnOptions = {}) =>
  Column({
    type: 'numeric',
    precision: 24,
    scale: 8,
    transformer: decimalTransformer,
    ...options,
  });
