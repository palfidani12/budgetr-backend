/** One regular transaction, as far as pairing it with another is concerned. */
export type Leg = {
  id: string;
  pocketId: string;
  currency: string;
  /** Negative for money out. */
  amount: number;
  time: Date;
};

/** Converts an amount between currencies as of a day, or null when a rate is missing. */
export type Convert = (
  amount: number,
  from: string,
  to: string,
  day: Date,
) => number | null;

/** The two sides of one transfer rarely book more than a few days apart. */
export const MAX_DAYS_APART = 3;
/**
 * How far the received amount may be from the day's reference rate.
 * Exchange services add a spread of a few percent.
 */
export const RATE_TOLERANCE = 0.05;

const DAY_MS = 86_400_000;

/**
 * Likely transfers among regular transactions: money out of one pocket and
 * money into another within a few days, with amounts that agree at the
 * reference exchange rate (exactly, for the same currency). Each transaction
 * is used at most once, closest matches first.
 */
export const matchTransfers = (legs: Leg[], convert: Convert) => {
  const outgoing = legs.filter((leg) => leg.amount < 0);
  const incoming = legs.filter((leg) => leg.amount > 0);

  const candidates: { out: Leg; into: Leg; score: number }[] = [];
  for (const out of outgoing) {
    for (const into of incoming) {
      const days = Math.abs(into.time.getTime() - out.time.getTime()) / DAY_MS;
      if (into.pocketId === out.pocketId || days > MAX_DAYS_APART) continue;

      const sent = -out.amount;
      let error: number;
      if (out.currency === into.currency) {
        if (Math.abs(sent - into.amount) >= 0.005) continue;
        error = 0;
      } else {
        const expected = convert(sent, out.currency, into.currency, out.time);
        if (expected === null || expected <= 0) continue;
        // A cent of slack in the received currency, for tiny rounded amounts
        const slack = expected * RATE_TOLERANCE + 0.01;
        if (Math.abs(into.amount - expected) > slack) continue;
        error = Math.abs(into.amount - expected) / expected;
      }
      // A closer rate counts most; the day gap breaks ties
      candidates.push({ out, into, score: error + days * 0.01 });
    }
  }

  candidates.sort((a, b) => a.score - b.score);
  const used = new Set<string>();
  const pairs: { outgoing: Leg; incoming: Leg }[] = [];
  for (const { out, into } of candidates) {
    if (used.has(out.id) || used.has(into.id)) continue;
    used.add(out.id);
    used.add(into.id);
    pairs.push({ outgoing: out, incoming: into });
  }
  return pairs.sort(
    (a, b) => b.outgoing.time.getTime() - a.outgoing.time.getTime(),
  );
};
