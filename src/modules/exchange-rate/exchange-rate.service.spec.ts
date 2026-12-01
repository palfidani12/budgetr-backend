import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { ExchangeRateService } from './exchange-rate.service';

describe('ExchangeRateService', () => {
  const config = { get: jest.fn() } as unknown as ConfigService;
  const fetchMock = jest.fn();
  let service: ExchangeRateService;

  const okResponse = (date = '2024-01-01') => ({
    ok: true,
    status: 200,
    json: () =>
      Promise.resolve({
        amount: 1,
        base: 'EUR',
        date,
        rates: { HUF: 400, USD: 1.1 },
      }),
  });

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    jest.setSystemTime(new Date('2024-01-01T08:00:00Z'));
    fetchMock.mockReset();
    global.fetch = fetchMock;
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    service = new ExchangeRateService(config);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('should fetch the rates and include the base currency', async () => {
    fetchMock.mockResolvedValue(okResponse());

    await expect(service.getRates()).resolves.toEqual({
      date: '2024-01-01',
      rates: { EUR: 1, HUF: 400, USD: 1.1 },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.frankfurter.dev/v1/latest',
      expect.anything(),
    );
  });

  it('should serve cached rates and share one request between callers', async () => {
    fetchMock.mockResolvedValue(okResponse());

    await Promise.all([service.getRates(), service.getRates()]);
    await service.getRates();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('should refresh once the cache is older than 6 hours', async () => {
    fetchMock.mockResolvedValue(okResponse());
    await service.getRates();

    jest.setSystemTime(new Date('2024-01-01T15:00:00Z'));
    fetchMock.mockResolvedValue(okResponse('2024-01-02'));

    await expect(service.getRates()).resolves.toEqual(
      expect.objectContaining({ date: '2024-01-02' }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('should keep the last known rates when a refresh fails', async () => {
    fetchMock.mockResolvedValue(okResponse());
    await service.getRates();

    jest.setSystemTime(new Date('2024-01-01T15:00:00Z'));
    fetchMock.mockRejectedValue(new Error('offline'));

    await expect(service.getRates()).resolves.toEqual(
      expect.objectContaining({ date: '2024-01-01' }),
    );
  });

  it('should return null when no rates were ever fetched', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503 });

    await expect(service.getRates()).resolves.toBeNull();
  });

  describe('convert', () => {
    const rates = { date: '2024-01-01', rates: { EUR: 1, HUF: 400, USD: 1.1 } };

    it('should convert through EUR', () => {
      expect(service.convert(400, 'HUF', 'EUR', rates)).toBe(1);
      expect(service.convert(1000, 'HUF', 'USD', rates)).toBeCloseTo(2.75);
    });

    it('should return the amount unchanged for the same currency', () => {
      expect(service.convert(12.5, 'RSD', 'RSD', rates)).toBe(12.5);
    });

    it('should return null for currencies without a rate', () => {
      expect(service.convert(100, 'RSD', 'EUR', rates)).toBeNull();
    });
  });

  describe('ratesForDays', () => {
    const series = {
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          base: 'EUR',
          rates: {
            '2023-12-01': { HUF: 380 },
            '2023-12-04': { HUF: 382 },
          },
        }),
    };

    it("uses each day's rate, the last working day before a weekend, and the latest for today", async () => {
      fetchMock
        .mockResolvedValueOnce(okResponse())
        .mockResolvedValueOnce(series);

      const on = await service.ratesForDays([
        '2023-12-01',
        '2023-12-03',
        '2023-12-04',
        '2024-01-01',
      ]);

      expect(fetchMock).toHaveBeenLastCalledWith(
        'https://api.frankfurter.dev/v1/2023-11-21..2023-12-04',
        expect.anything(),
      );
      expect(on('2023-12-01')?.rates.HUF).toBe(380);
      expect(on('2023-12-03')?.rates.HUF).toBe(380); // Sunday: Friday's rate
      expect(on('2023-12-04')?.rates.HUF).toBe(382);
      expect(on('2024-01-01')?.rates.HUF).toBe(400); // today: latest
      expect(on('2023-12-04')?.rates.EUR).toBe(1);
    });

    it('fetches a past range only once and falls back to the latest rates when it fails', async () => {
      fetchMock
        .mockResolvedValueOnce(okResponse())
        .mockResolvedValueOnce(series);
      await service.ratesForDays(['2023-12-04']);
      const again = await service.ratesForDays(['2023-12-04']);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(again('2023-12-04')?.rates.HUF).toBe(382);

      const failing = new ExchangeRateService(config);
      fetchMock
        .mockResolvedValueOnce(okResponse())
        .mockRejectedValueOnce(new Error('offline'));
      const fallback = await failing.ratesForDays(['2023-06-01']);
      expect(fallback('2023-06-01')?.rates.HUF).toBe(400);
    });
  });
});
