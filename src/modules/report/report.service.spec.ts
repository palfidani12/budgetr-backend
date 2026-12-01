import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { ExchangeRateService } from 'src/modules/exchange-rate/exchange-rate.service';
import { recentMonths, ReportService } from './report.service';

describe('ReportService', () => {
  describe('recentMonths', () => {
    it('should count back across the year boundary', () => {
      expect(recentMonths(3, 'UTC', new Date('2027-01-15T00:00:00Z'))).toEqual([
        '2026-11',
        '2026-12',
        '2027-01',
      ]);
    });

    it("should use the user's time zone to decide the current month", () => {
      // 23:30 on Nov 30 in New York is already December in UTC
      const now = new Date('2026-12-01T04:30:00Z');
      expect(recentMonths(1, 'America/New_York', now)).toEqual(['2026-11']);
      expect(recentMonths(1, 'UTC', now)).toEqual(['2026-12']);
    });
  });

  describe('cashflow', () => {
    const rows = jest.fn();
    const qb: Record<string, unknown> = {};
    for (const m of [
      'innerJoin',
      'select',
      'addSelect',
      'where',
      'andWhere',
      'setParameter',
      'groupBy',
      'addGroupBy',
    ]) {
      qb[m] = () => qb;
    }
    qb.getRawMany = rows;
    const service = new ReportService(
      { createQueryBuilder: () => qb } as unknown as Repository<Transaction>,
      {
        findOneBy: () => Promise.resolve({ baseCurrency: 'EUR' }),
      } as unknown as Repository<User>,
      Object.assign(new ExchangeRateService({} as never), {
        getRates: () =>
          Promise.resolve({ date: '2026-11-27', rates: { EUR: 1, HUF: 400 } }),
        // One set of rates for every day
        ratesForDays: () =>
          Promise.resolve(() => ({
            date: '2026-11-27',
            rates: { EUR: 1, HUF: 400 },
          })),
      }),
    );

    it('should reject unknown time zones', async () => {
      await expect(service.cashflow('u', 6, 'Mars/Olympus')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should fill every month and convert to the base currency', async () => {
      const months = recentMonths(3, 'UTC');
      rows.mockResolvedValue([
        {
          month: months[2],
          currency: 'EUR',
          income: '3000',
          expenses: '1200.50',
        },
        { month: months[2], currency: 'HUF', income: '0', expenses: '40000' },
        { month: months[0], currency: 'EUR', income: '0', expenses: '10' },
      ]);

      const result = await service.cashflow('u', 3, 'UTC');

      expect(result.months).toEqual([
        { month: months[0], income: 0, expenses: 10, net: -10 },
        { month: months[1], income: 0, expenses: 0, net: 0 },
        { month: months[2], income: 3000, expenses: 1300.5, net: 1699.5 },
      ]);
    });
  });
});
