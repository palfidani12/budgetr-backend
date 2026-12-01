import { Leg, matchTransfers } from './transfer-matching';

describe('matchTransfers', () => {
  // 1 EUR = 366 HUF
  const convert = (amount: number, from: string, to: string) =>
    from === to
      ? amount
      : from === 'HUF' && to === 'EUR'
        ? amount / 366
        : from === 'EUR' && to === 'HUF'
          ? amount * 366
          : null;
  const leg = (
    id: string,
    pocketId: string,
    amount: number,
    day: number,
  ): Leg => ({
    id,
    pocketId,
    currency: pocketId === 'huf' ? 'HUF' : pocketId === 'usd' ? 'USD' : 'EUR',
    amount,
    time: new Date(Date.UTC(2026, 7, day, 12)),
  });
  const ids = (pairs: ReturnType<typeof matchTransfers>) =>
    pairs.map((p) => [p.outgoing.id, p.incoming.id]);

  it('pairs an exchange at the reference rate, a day apart', () => {
    const pairs = matchTransfers(
      [leg('out', 'huf', -38428.57, 6), leg('in', 'eur', 105, 7)],
      convert,
    );
    expect(ids(pairs)).toEqual([['out', 'in']]);
  });

  it('uses the rate to tell same-day exchanges apart, each leg once', () => {
    const pairs = matchTransfers(
      [
        leg('big-out', 'huf', -1080.96, 20),
        leg('tiny-out', 'huf', -4, 20),
        leg('small-in', 'eur', 0.01, 20),
        leg('big-in', 'eur', 2.95, 20),
      ],
      convert,
    );
    expect(ids(pairs).sort()).toEqual([
      ['big-out', 'big-in'],
      ['tiny-out', 'small-in'],
    ]);
  });

  it('needs equal amounts in the same currency, and another pocket', () => {
    const pairs = matchTransfers(
      [
        leg('a', 'eur', -50, 3),
        leg('b', 'eur2', 50, 3),
        leg('c', 'eur', -20, 3),
        leg('d', 'eur', 20, 3), // same pocket as c: a refund, not a transfer
        leg('e', 'eur2', 19.5, 3),
      ],
      convert,
    );
    expect(ids(pairs)).toEqual([['a', 'b']]);
  });

  it('skips pairs too far apart, off-rate, or without a rate', () => {
    const pairs = matchTransfers(
      [
        leg('late-out', 'huf', -36600, 1),
        leg('late-in', 'eur', 100, 5),
        leg('off-out', 'huf', -36600, 10),
        leg('off-in', 'eur', 80, 10),
        leg('usd-out', 'usd', -10, 12),
        leg('usd-in', 'eur', 9, 12),
      ],
      convert,
    );
    expect(pairs).toEqual([]);
  });
});
