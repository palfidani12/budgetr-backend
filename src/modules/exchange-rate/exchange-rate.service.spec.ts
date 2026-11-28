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
});
