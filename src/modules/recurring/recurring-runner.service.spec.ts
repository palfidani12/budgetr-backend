import { DataSource } from 'typeorm';
import { RecurrenceFrequency } from 'src/database/enums/recurrence-frequency.enum';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { RecurringTransaction } from 'src/database/typeorm-entities/recurring-transaction.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import {
  MAX_CATCH_UP,
  RecurringRunnerService,
} from './recurring-runner.service';

describe('RecurringRunnerService', () => {
  const locked = { getOne: jest.fn() };
  const lockQuery = {
    setLock: () => lockQuery,
    setOnLocked: () => lockQuery,
    where: () => locked,
  };
  const manager = {
    getRepository: () => ({ createQueryBuilder: () => lockQuery }),
    findOne: jest.fn(),
    create: jest.fn((_entity: unknown, fields: object) => fields),
    save: jest.fn((entity: object) => Promise.resolve(entity)),
    update: jest.fn(),
    increment: jest.fn(),
  };
  const dataSource = {
    transaction: (work: (m: typeof manager) => Promise<unknown>) =>
      work(manager),
    getRepository: () => ({ find: jest.fn().mockResolvedValue([]) }),
  } as unknown as DataSource;
  const runner = new RecurringRunnerService(dataSource);

  const schedule = (overrides: Partial<RecurringTransaction> = {}) =>
    ({
      id: 'rent',
      amount: -800,
      name: 'Rent',
      vendorName: 'Landlord',
      startDate: '2026-09-01',
      endDate: null,
      frequency: RecurrenceFrequency.MONTHLY,
      interval: 1,
      occurrencesCreated: 0,
      nextRunDate: '2026-09-01',
      active: true,
      moneyPocket: { id: 'checking', currency: 'EUR' },
      category: { id: 'housing' },
      ...overrides,
    }) as RecurringTransaction;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const created = () =>
    manager.create.mock.calls
      .filter(([entity]) => entity === Transaction)
      .map(([, fields]) => fields as Record<string, unknown>);

  it('should create every missed occurrence up to today and schedule the next one', async () => {
    locked.getOne.mockResolvedValue(schedule());
    manager.findOne.mockResolvedValue(schedule());

    await expect(runner.processOne('rent', '2026-11-29')).resolves.toBe(3);

    expect(created().map((t) => t.transactionTime)).toEqual([
      '2026-09-01T12:00:00.000Z',
      '2026-10-01T12:00:00.000Z',
      '2026-11-01T12:00:00.000Z',
    ]);
    expect(created()[0]).toEqual(
      expect.objectContaining({
        amount: -800,
        currency: 'EUR',
        name: 'Rent',
        category: { id: 'housing' },
        recurringTransaction: { id: 'rent' },
      }),
    );
    expect(manager.increment).toHaveBeenCalledTimes(3);
    expect(manager.increment).toHaveBeenCalledWith(
      MoneyPocket,
      { id: 'checking' },
      'balance',
      -800,
    );
    expect(manager.update).toHaveBeenCalledWith(
      RecurringTransaction,
      { id: 'rent' },
      { occurrencesCreated: 3, nextRunDate: '2026-12-01' },
    );
  });

  it('should finish the schedule after its end date', async () => {
    const s = schedule({ endDate: '2026-10-15' });
    locked.getOne.mockResolvedValue(s);
    manager.findOne.mockResolvedValue(s);

    await expect(runner.processOne('rent', '2026-11-29')).resolves.toBe(2);
    expect(manager.update).toHaveBeenCalledWith(
      RecurringTransaction,
      { id: 'rent' },
      { occurrencesCreated: 2, nextRunDate: null },
    );
  });

  it('should do nothing for a paused, finished or locked schedule', async () => {
    for (const lockedRow of [
      schedule({ active: false }),
      schedule({ nextRunDate: null }),
      null, // another run holds the lock
    ]) {
      locked.getOne.mockResolvedValueOnce(lockedRow);
      await expect(runner.processOne('rent', '2026-11-29')).resolves.toBe(0);
    }
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('should not create anything before the next date', async () => {
    const s = schedule({ nextRunDate: '2026-12-01', occurrencesCreated: 3 });
    locked.getOne.mockResolvedValue(s);
    manager.findOne.mockResolvedValue(s);

    await expect(runner.processOne('rent', '2026-11-29')).resolves.toBe(0);
  });

  it('should pause a schedule whose account was deleted', async () => {
    locked.getOne.mockResolvedValue(schedule());
    manager.findOne.mockResolvedValue({ ...schedule(), moneyPocket: null });

    await expect(runner.processOne('rent', '2026-11-29')).resolves.toBe(0);
    expect(manager.update).toHaveBeenCalledWith(
      RecurringTransaction,
      { id: 'rent' },
      { active: false },
    );
  });

  it('should cap how much a single run catches up', async () => {
    const s = schedule({
      frequency: RecurrenceFrequency.DAILY,
      startDate: '2020-01-01',
      nextRunDate: '2020-01-01',
    });
    locked.getOne.mockResolvedValue(s);
    manager.findOne.mockResolvedValue(s);

    await expect(runner.processOne('rent', '2026-11-29')).resolves.toBe(
      MAX_CATCH_UP,
    );
  });
});
