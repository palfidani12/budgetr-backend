import { RecurrenceFrequency } from 'src/database/enums/recurrence-frequency.enum';

export type PastTransaction = {
  pocketId: string;
  name: string;
  vendorName: string;
  amount: number;
  currency: string;
  /** YYYY-MM-DD */
  day: string;
  categoryId: string | null;
};

export type RecurringSuggestion = {
  name: string;
  vendorName: string;
  moneyPocketId: string;
  /** The latest amount, signed like a transaction. */
  amount: number;
  currency: string;
  frequency: RecurrenceFrequency.WEEKLY | RecurrenceFrequency.MONTHLY;
  occurrences: number;
  lastDate: string;
  /** When the next one is expected: the start date for a schedule. */
  nextDate: string;
  categoryId: string | null;
};

const DAY_MS = 86_400_000;
const daysBetween = (a: string, b: string) =>
  Math.round(
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS,
  );
const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
const addMonth = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  // Clamp to the month's last day (Jan 31 → Feb 28)
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
};
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Same merchant: lowercase, digits and punctuation dropped ("NETFLIX.COM 4829" = "Netflix.com"). */
export const merchantKey = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-zÀ-ɏ]+/g, ' ')
    .trim();

const PATTERNS = [
  {
    frequency: RecurrenceFrequency.MONTHLY as const,
    median: [26, 35],
    each: [20, 40],
    next: addMonth,
    period: 31,
  },
  {
    frequency: RecurrenceFrequency.WEEKLY as const,
    median: [6, 8],
    each: [5, 9],
    next: (day: string) => addDays(day, 7),
    period: 7,
  },
];

/**
 * Payments that look like a schedule: the same merchant in the same account at least three
 * times, a week or a month apart, with amounts within 15% of each other, the last one recent
 * enough that it's probably still running.
 */
export const detectRecurring = (
  transactions: PastTransaction[],
  today: string,
): RecurringSuggestion[] => {
  const groups = new Map<string, PastTransaction[]>();
  for (const t of transactions) {
    const merchant = merchantKey(t.vendorName || t.name);
    if (!merchant || t.amount === 0) continue;
    const key = `${t.pocketId}|${merchant}|${Math.sign(t.amount)}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }

  const suggestions: RecurringSuggestion[] = [];
  for (const group of groups.values()) {
    // One per day, so a split payment doesn't look like a weekly one
    const byDay = [...new Map(group.map((t) => [t.day, t])).values()].sort(
      (a, b) => a.day.localeCompare(b.day),
    );
    if (byDay.length < 3) continue;
    const gaps = byDay.slice(1).map((t, i) => daysBetween(byDay[i].day, t.day));
    const amounts = byDay.map((t) => Math.abs(t.amount));
    if (Math.max(...amounts) > Math.min(...amounts) * 1.15) continue;

    const pattern = PATTERNS.find((p) => {
      const typical = median(gaps);
      return (
        typical >= p.median[0] &&
        typical <= p.median[1] &&
        gaps.every((gap) => gap >= p.each[0] && gap <= p.each[1])
      );
    });
    if (!pattern) continue;
    const last = byDay[byDay.length - 1];
    if (daysBetween(last.day, today) > pattern.period * 1.5) continue; // stopped

    let next = pattern.next(last.day);
    while (next <= today) next = pattern.next(next);
    suggestions.push({
      name: last.name,
      vendorName: last.vendorName,
      moneyPocketId: last.pocketId,
      amount: last.amount,
      currency: last.currency,
      frequency: pattern.frequency,
      occurrences: byDay.length,
      lastDate: last.day,
      nextDate: next,
      categoryId: last.categoryId,
    });
  }
  return suggestions.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
};
