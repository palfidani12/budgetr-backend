import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { ExchangeRateService } from 'src/modules/exchange-rate/exchange-rate.service';
import { roundMoney } from 'src/modules/transaction/pocket-balance';

export type CashflowMonth = {
  /** YYYY-MM */
  month: string;
  income: number;
  /** Positive. */
  expenses: number;
  /** income - expenses */
  net: number;
};

export type Cashflow = {
  baseCurrency: string;
  timeZone: string;
  ratesDate: string | null;
  unconvertedCurrencies: string[];
  /** Oldest first, every month present even without transactions. */
  months: CashflowMonth[];
};

const isValidTimeZone = (timeZone: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
};

/** The last `count` months as YYYY-MM, oldest first, as seen in timeZone. */
export const recentMonths = (
  count: number,
  timeZone: string,
  now = new Date(),
) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === 'year')!.value);
  const month = Number(parts.find((p) => p.type === 'month')!.value);
  return Array.from({ length: count }, (_, i) => {
    const total = year * 12 + (month - 1) - (count - 1 - i);
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  });
};

@Injectable()
export class ReportService {
  constructor(
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private exchangeRateService: ExchangeRateService,
  ) {}

  /**
   * Income and spending per month in the base currency. Only regular
   * transactions count (no transfers or balance corrections). Amounts in
   * other currencies are converted at the ECB rate of their own day.
   */
  async cashflow(
    userId: string,
    monthCount = 6,
    timeZone = 'UTC',
  ): Promise<Cashflow> {
    if (!isValidTimeZone(timeZone)) {
      throw new BadRequestException(`Unknown time zone "${timeZone}"`);
    }
    const months = recentMonths(monthCount, timeZone);

    const [user, rows] = await Promise.all([
      this.userRepository.findOneBy({ id: userId }),
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('t.moneyPocket', 'mp')
        .select(
          `to_char(date_trunc('month', t.transactionTime AT TIME ZONE :tz), 'YYYY-MM')`,
          'month',
        )
        .addSelect('t.currency', 'currency')
        .addSelect(
          `to_char(t.transactionTime AT TIME ZONE :tz, 'YYYY-MM-DD')`,
          'day',
        )
        .addSelect(
          'COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0)',
          'income',
        )
        .addSelect(
          'COALESCE(SUM(CASE WHEN t.amount < 0 THEN -t.amount ELSE 0 END), 0)',
          'expenses',
        )
        .where('mp.userId = :userId', { userId })
        .andWhere('mp.deletedAt IS NULL')
        .andWhere('t.kind = :kind', { kind: TransactionKind.REGULAR })
        .andWhere(
          `(t.transactionTime AT TIME ZONE :tz) >= to_date(:firstMonth, 'YYYY-MM')`,
          {
            firstMonth: months[0],
          },
        )
        .setParameter('tz', timeZone)
        .groupBy('month')
        .addGroupBy('t.currency')
        .addGroupBy('day')
        .getRawMany<{
          month: string;
          currency: string;
          day: string;
          income: string;
          expenses: string;
        }>(),
    ]);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const baseCurrency = user.baseCurrency;

    const unconverted = new Set<string>();
    // Each day's amounts at that day's rate
    const ratesOn = await this.exchangeRateService.ratesForDays(
      rows.filter((row) => row.currency !== baseCurrency).map((row) => row.day),
    );
    const latestRates = ratesOn(new Date().toISOString().slice(0, 10));
    const convert = (amount: number, currency: string, day: string) => {
      if (currency === baseCurrency) return amount;
      const rates = ratesOn(day);
      const value = rates
        ? this.exchangeRateService.convert(
            amount,
            currency,
            baseCurrency,
            rates,
          )
        : null;
      if (value === null) unconverted.add(currency);
      return value ?? 0;
    };

    const byMonth = new Map(
      months.map((month) => [month, { month, income: 0, expenses: 0, net: 0 }]),
    );
    for (const row of rows) {
      const bucket = byMonth.get(row.month);
      if (!bucket) continue; // future-dated transactions
      bucket.income += convert(Number(row.income), row.currency, row.day);
      bucket.expenses += convert(Number(row.expenses), row.currency, row.day);
    }

    return {
      baseCurrency,
      timeZone,
      ratesDate: latestRates?.date ?? null,
      unconvertedCurrencies: [...unconverted],
      months: [...byMonth.values()].map((m) => ({
        month: m.month,
        income: roundMoney(m.income),
        expenses: roundMoney(m.expenses),
        net: roundMoney(m.income - m.expenses),
      })),
    };
  }
}
