import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type ExchangeRates = {
  /** Day the rates were published (YYYY-MM-DD). */
  date: string;
  /** Units of each currency per 1 EUR, including EUR itself. */
  rates: Record<string, number>;
};

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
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
