import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type ExchangeRates = {
  /** Day the rates were published (YYYY-MM-DD). */
  date: string;
  /** Units of each currency per 1 EUR, including EUR itself. */
  rates: Record<string, number>;
};

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
/** Weekends and holidays have no rates; look this many days back for the last published ones. */
const LOOKBACK_DAYS = 10;

/** YYYY-MM-DD, `days` later (or earlier when negative). */
const shiftDay = (day: string, days: number) =>
  new Date(new Date(`${day}T00:00:00Z`).getTime() + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/** Finds the rates that applied on a day (YYYY-MM-DD). */
export type RatesOnDay = (day: string) => ExchangeRates | null;
const DEFAULT_RATES_URL = 'https://api.frankfurter.dev/v1/latest';

/**
 * Daily reference rates published by the European Central Bank, fetched from
 * Frankfurter (free, no API key; only currency codes are sent). Rates change
 * once per working day, so they are cached in memory. If a refresh fails the
 * last known rates are kept.
 *
 * ECB rates cover about 30 major currencies. Callers must handle currencies
 * that can't be converted.
 */
@Injectable()
export class ExchangeRateService {
  private readonly logger = new Logger(ExchangeRateService.name);
  private cache: { rates: ExchangeRates; fetchedAt: number } | null = null;
  private inFlight: Promise<ExchangeRates | null> | null = null;
  /** Published rates by day. Past days never change, so they stay cached. */
  private daily = new Map<string, ExchangeRates>();
  private seriesQueue: Promise<unknown> = Promise.resolve();

  constructor(private config: ConfigService) {}

  async getRates(): Promise<ExchangeRates | null> {
    if (this.cache && Date.now() - this.cache.fetchedAt < CACHE_TTL_MS) {
      return this.cache.rates;
    }
    // Share one request between concurrent callers
    this.inFlight ??= this.fetchRates().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  /**
   * Converts using EUR as the pivot. Returns null when either currency isn't
   * covered by the rates.
   */
  convert(
    amount: number,
    from: string,
    to: string,
    rates: ExchangeRates,
  ): number | null {
    if (from === to) {
      return amount;
    }
    const fromRate = rates.rates[from];
    const toRate = rates.rates[to];
    if (!fromRate || !toRate) {
      return null;
    }
    return (amount / fromRate) * toRate;
  }

  /**
   * Rates for converting amounts as of their own day: a transaction from
   * March uses March's rate. Days without published rates (weekends,
   * holidays) use the last earlier ones; today, future days and failed
   * lookups use the latest rates.
   */
  async ratesForDays(days: string[]): Promise<RatesOnDay> {
    const latest = await this.getRates();
    const today = new Date().toISOString().slice(0, 10);
    const past = [...new Set(days)].filter((day) => day < today).sort();
    const missing = past.filter((day) => !this.lookup(day));
    if (missing.length > 0) {
      // One request at a time, so concurrent callers reuse what the first one fetched
      const run = this.seriesQueue.then(() =>
        this.fetchSeries(
          shiftDay(missing[0], -LOOKBACK_DAYS),
          missing[missing.length - 1],
        ),
      );
      this.seriesQueue = run.catch(() => undefined);
      await run;
    }
    return (day) => (day < today ? (this.lookup(day) ?? latest) : latest);
  }

  private lookup(day: string) {
    for (let back = 0; back <= LOOKBACK_DAYS; back += 1) {
      const rates = this.daily.get(shiftDay(day, -back));
      if (rates) return rates;
    }
    return null;
  }

  /** Daily rates for a range, from the same Frankfurter host as the latest ones. */
  private async fetchSeries(from: string, to: string) {
    const latestUrl =
      this.config.get<string>('EXCHANGE_RATES_URL') ?? DEFAULT_RATES_URL;
    if (!latestUrl.endsWith('/latest')) return; // a custom source without history
    const url = `${latestUrl.slice(0, -'/latest'.length)}/${from}..${to}`;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = (await response.json()) as {
        base: string;
        rates: Record<string, Record<string, number>>;
      };
      for (const [day, rates] of Object.entries(body.rates)) {
        this.daily.set(day, {
          date: day,
          rates: { ...rates, [body.base]: 1 },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Could not fetch exchange rates for ${from}..${to}: ${String(error)}`,
      );
    }
  }

  private async fetchRates(): Promise<ExchangeRates | null> {
    const url =
      this.config.get<string>('EXCHANGE_RATES_URL') ?? DEFAULT_RATES_URL;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const body = (await response.json()) as {
        base: string;
        date: string;
        rates: Record<string, number>;
      };
      const rates: ExchangeRates = {
        date: body.date,
        rates: { ...body.rates, [body.base]: 1 },
      };
      this.cache = { rates, fetchedAt: Date.now() };
      return rates;
    } catch (error) {
      this.logger.warn(`Could not refresh exchange rates: ${String(error)}`);
      // Stale rates are better than none for a net worth estimate
      return this.cache?.rates ?? null;
    }
  }
}
