import { RecurrenceFrequency } from 'src/database/enums/recurrence-frequency.enum';

/**
 * Date math for recurring transactions, on plain YYYY-MM-DD strings in UTC so
 * server time zones and daylight saving can't shift a payment to another day.
 */

const parse = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
};

const format = (year: number, month: number, day: number) =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

const addDays = (date: string, days: number) => {
  const { year, month, day } = parse(date);
  const result = new Date(Date.UTC(year, month - 1, day + days));
  return format(
    result.getUTCFullYear(),
    result.getUTCMonth() + 1,
    result.getUTCDate(),
  );
};

/** Adds months, keeping the start's day of month where it exists (Jan 31 → Feb 28 → Mar 31). */
const addMonths = (date: string, months: number) => {
  const { year, month, day } = parse(date);
  const total = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = (total % 12) + 1;
  return format(
    targetYear,
    targetMonth,
    Math.min(day, daysInMonth(targetYear, targetMonth)),
  );
};

/**
 * The date of the nth occurrence (0 = startDate). Always computed from the
 * start date, so a short month doesn't permanently move later occurrences.
 */
export const occurrenceDate = (
  startDate: string,
  frequency: RecurrenceFrequency,
  interval: number,
  n: number,
): string => {
  switch (frequency) {
    case RecurrenceFrequency.DAILY:
      return addDays(startDate, n * interval);
    case RecurrenceFrequency.WEEKLY:
      return addDays(startDate, n * interval * 7);
    case RecurrenceFrequency.MONTHLY:
      return addMonths(startDate, n * interval);
    case RecurrenceFrequency.YEARLY:
      return addMonths(startDate, n * interval * 12);
  }
};

/** Today's date (UTC) as YYYY-MM-DD. */
export const todayUtc = (now = new Date()) => now.toISOString().slice(0, 10);

export const isValidDate = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const { year, month, day } = parse(date);
  return (
    month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
  );
};
