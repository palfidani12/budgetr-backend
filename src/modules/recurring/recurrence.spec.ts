import { RecurrenceFrequency } from 'src/database/enums/recurrence-frequency.enum';
import { isValidDate, occurrenceDate, todayUtc } from './recurrence';

describe('recurrence', () => {
  const nth = (
    start: string,
    frequency: RecurrenceFrequency,
    n: number,
    interval = 1,
  ) => occurrenceDate(start, frequency, interval, n);

  it('should step days and weeks', () => {
    expect(nth('2026-02-27', RecurrenceFrequency.DAILY, 3)).toBe('2026-03-02');
    expect(nth('2026-12-28', RecurrenceFrequency.WEEKLY, 1)).toBe('2027-01-04');
    expect(nth('2026-01-01', RecurrenceFrequency.WEEKLY, 2, 2)).toBe(
      '2026-01-29',
    );
  });

  it('should clamp to the end of short months without drifting', () => {
    const start = '2026-01-31';
    expect(nth(start, RecurrenceFrequency.MONTHLY, 1)).toBe('2026-02-28');
    expect(nth(start, RecurrenceFrequency.MONTHLY, 2)).toBe('2026-03-31');
    expect(nth(start, RecurrenceFrequency.MONTHLY, 3)).toBe('2026-04-30');
    expect(nth('2027-12-15', RecurrenceFrequency.MONTHLY, 1)).toBe(
      '2028-01-15',
    );
  });

  it('should handle leap days for yearly and every-n-months', () => {
    expect(nth('2028-02-29', RecurrenceFrequency.YEARLY, 1)).toBe('2029-02-28');
    expect(nth('2028-02-29', RecurrenceFrequency.YEARLY, 4)).toBe('2032-02-29');
    expect(nth('2026-01-15', RecurrenceFrequency.MONTHLY, 2, 3)).toBe(
      '2026-07-15',
    );
  });

  it('should validate dates', () => {
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('26-1-1')).toBe(false);
  });

  it('should give the UTC date', () => {
    expect(todayUtc(new Date('2026-11-29T23:30:00-05:00'))).toBe('2026-11-30');
  });
});
