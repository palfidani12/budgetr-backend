import { RecurrenceFrequency } from 'src/database/enums/recurrence-frequency.enum';
import { detectRecurring, PastTransaction } from './recurring-detection';

const tx = (
  day: string,
  amount: number,
  vendorName = 'Netflix.com',
  pocketId = 'main',
): PastTransaction => ({
  pocketId,
  name: vendorName,
  vendorName,
  amount,
  currency: 'EUR',
  day,
  categoryId: 'subs',
});

describe('detectRecurring', () => {
  it('finds a monthly payment and expects the next one a month after the last', () => {
    const [netflix] = detectRecurring(
      [
        tx('2026-08-14', -12.99),
        tx('2026-09-14', -12.99),
        tx('2026-10-14', -13.99, 'NETFLIX.COM 4829'),
        tx('2026-11-14', -13.99),
      ],
      '2026-12-01',
    );
    expect(netflix).toEqual(
      expect.objectContaining({
        frequency: RecurrenceFrequency.MONTHLY,
        amount: -13.99,
        occurrences: 4,
        lastDate: '2026-11-14',
        nextDate: '2026-12-14',
      }),
    );
  });

  it('finds weekly ones and skips irregular, stopped, changing or too-few payments', () => {
    const found = detectRecurring(
      [
        tx('2026-11-03', -5, 'Gym'),
        tx('2026-11-10', -5, 'Gym'),
        tx('2026-11-17', -5, 'Gym'),
        tx('2026-11-24', -5, 'Gym'),
        // irregular
        tx('2026-09-01', -20, 'Lidl'),
        tx('2026-09-04', -35, 'Lidl'),
        tx('2026-10-20', -22, 'Lidl'),
        // stopped in the summer
        tx('2026-04-01', -9, 'Spotify'),
        tx('2026-05-01', -9, 'Spotify'),
        tx('2026-06-01', -9, 'Spotify'),
        // amount changes too much
        tx('2026-09-05', -40, 'Electric'),
        tx('2026-10-05', -80, 'Electric'),
        tx('2026-11-05', -55, 'Electric'),
        // only twice
        tx('2026-10-10', -7, 'Cloud'),
        tx('2026-11-10', -7, 'Cloud'),
      ],
      '2026-12-01',
    );
    expect(found.map((s) => [s.vendorName, s.frequency, s.nextDate])).toEqual([
      ['Gym', RecurrenceFrequency.WEEKLY, '2026-12-08'],
    ]);
  });

  it('keeps accounts and money in or out apart, and clamps month ends', () => {
    const found = detectRecurring(
      [
        tx('2026-09-30', 2000, 'Employer'),
        tx('2026-10-31', 2000, 'Employer'),
        tx('2026-11-30', 2000, 'Employer'),
        tx('2026-11-30', -2000, 'Employer', 'other'),
      ],
      '2026-12-01',
    );
    expect(found).toHaveLength(1);
    expect(found[0].nextDate).toBe('2026-12-30');
  });
});
