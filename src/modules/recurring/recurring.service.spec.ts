import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException } from '@nestjs/common';
import { RecurringTransaction } from 'src/database/typeorm-entities/recurring-transaction.entity';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { RecurrenceFrequency } from 'src/database/enums/recurrence-frequency.enum';
import { CategoryService } from 'src/modules/category/category.service';
import { RecurringService } from './recurring.service';
import { RecurringRunnerService } from './recurring-runner.service';

describe('RecurringService', () => {
  let service: RecurringService;
  const userId = 'user-1';
  const recurringRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((fields: object) => fields),
    save: jest.fn((fields: object) => Promise.resolve({ id: 'r1', ...fields })),
    softRemove: jest.fn(),
  };
  const moneyPocketRepository = { findOneBy: jest.fn() };
  const categoryService = { resolveForTransaction: jest.fn() };
  const runner = { processOne: jest.fn() };
  const dto = {
    moneyPocketId: 'checking',
    amount: -800,
    name: 'Rent',
    startDate: '2026-12-01',
    frequency: RecurrenceFrequency.MONTHLY,
  };
  const stored = (overrides: Partial<RecurringTransaction> = {}) => ({
    id: 'r1',
    name: 'Rent',
    vendorName: '',
    amount: -800,
    currency: 'EUR',
    frequency: RecurrenceFrequency.MONTHLY,
    interval: 1,
    startDate: '2026-11-15',
    endDate: null,
    nextRunDate: '2026-12-15',
    occurrencesCreated: 1,
    active: true,
    moneyPocket: { id: 'checking', name: 'Checking' },
    category: null,
    ...overrides,
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        RecurringService,
        {
          provide: getRepositoryToken(RecurringTransaction),
          useValue: recurringRepository,
        },
        {
          provide: getRepositoryToken(MoneyPocket),
          useValue: moneyPocketRepository,
        },
        { provide: CategoryService, useValue: categoryService },
        { provide: RecurringRunnerService, useValue: runner },
      ],
    }).compile();
    service = module.get(RecurringService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    categoryService.resolveForTransaction.mockResolvedValue(undefined);
  });

  describe('create', () => {
    it('should reject impossible dates and an end before the start', async () => {
      await expect(
        service.create(userId, { ...dto, startDate: '2026-02-30' }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.create(userId, { ...dto, endDate: '2026-11-01' }),
      ).rejects.toThrow(BadRequestException);
    });

    it("should reject an account that isn't the user's", async () => {
      moneyPocketRepository.findOneBy.mockResolvedValue(null);
      await expect(service.create(userId, dto)).rejects.toThrow(
        BadRequestException,
      );
      expect(moneyPocketRepository.findOneBy).toHaveBeenCalledWith({
        id: 'checking',
        user: { id: userId },
      });
    });

    it("should use the account's currency and run anything already due", async () => {
      moneyPocketRepository.findOneBy.mockResolvedValue({
        id: 'checking',
        currency: 'HUF',
      });
      recurringRepository.findOne.mockResolvedValue(
        stored({ currency: 'HUF' }),
      );

      await service.create(userId, dto);

      expect(recurringRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          currency: 'HUF',
          nextRunDate: '2026-12-01',
          interval: 1,
        }),
      );
      expect(runner.processOne).toHaveBeenCalledWith('r1');
    });
  });

  describe('update', () => {
    it('should finish the schedule when the end date moves before the next run', async () => {
      recurringRepository.findOne.mockResolvedValue(stored());

      await service.update(userId, 'r1', { endDate: '2026-12-01' });

      expect(recurringRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ endDate: '2026-12-01', nextRunDate: null }),
      );
    });

    it('should restart a finished schedule when the end date is removed', async () => {
      recurringRepository.findOne.mockResolvedValue(
        stored({ endDate: '2026-11-30', nextRunDate: null }),
      );

      await service.update(userId, 'r1', { endDate: null });

      expect(recurringRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ endDate: null, nextRunDate: '2026-12-15' }),
      );
    });
  });

  describe('upcoming', () => {
    it('should list occurrences within the window, soonest first', async () => {
      recurringRepository.find.mockResolvedValue([
        stored({
          id: 'gym',
          name: 'Gym',
          frequency: RecurrenceFrequency.WEEKLY,
          startDate: '2026-11-30',
          nextRunDate: '2026-11-30',
          occurrencesCreated: 0,
        }),
        stored(),
        stored({ id: 'paused', active: false }),
      ]);

      const upcoming = await service.upcoming(userId, 14, '2026-11-29');

      // The window ends 2026-12-13, so Rent on 12-15 is outside it
      expect(upcoming.map((o) => `${o.date} ${o.name}`)).toEqual([
        '2026-11-30 Gym',
        '2026-12-07 Gym',
      ]);
    });
  });
});
