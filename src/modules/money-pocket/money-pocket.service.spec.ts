import { Test, TestingModule } from '@nestjs/testing';
import { MoneyPocketService } from './money-pocket.service';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { PocketType } from 'src/database/enums/pocket-type.enum';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import {
  ExchangeRates,
  ExchangeRateService,
} from 'src/modules/exchange-rate/exchange-rate.service';
import {
  InternalServerErrorException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

describe('MoneyPocketService', () => {
  let service: MoneyPocketService;
  const userId = 'a3e579dc-53fa-4d81-84c7-e914c017872c';
  const mockMoneyPocketRepository = {
    save: jest.fn(),
    create: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    softRemove: jest.fn(),
    count: jest.fn(),
  };
  const mockUserRepository = {
    findOneBy: jest.fn(),
  };
  const mockManager = {
    create: jest.fn(),
    save: jest.fn(),
    increment: jest.fn(),
    findOneByOrFail: jest.fn(),
    update: jest.fn(),
  };
  const rates: ExchangeRates = {
    date: '2024-01-01',
    rates: { EUR: 1, HUF: 400, USD: 1.1 },
  };
  const realExchangeRateService = new ExchangeRateService({} as never);
  const mockExchangeRateService = {
    getRates: jest.fn(),
    convert: jest.fn((...args: Parameters<ExchangeRateService['convert']>) =>
      realExchangeRateService.convert(...args),
    ),
  };
  const mockDataSource = {
    transaction: jest.fn(
      (work: (manager: typeof mockManager) => Promise<unknown>) =>
        work(mockManager),
    ),
  };

  const mockCreateMoneyPocketDto = {
    startBalance: 100,
    currency: 'HUF',
    pocketName: 'Erste bankszamla',
    pocketType: PocketType.CHECKING,
    iconUrl: '',
  };

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MoneyPocketService,
        {
          provide: getRepositoryToken(MoneyPocket),
          useValue: mockMoneyPocketRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: getDataSourceToken(),
          useValue: mockDataSource,
        },
        { provide: ExchangeRateService, useValue: mockExchangeRateService },
      ],
    }).compile();

    service = module.get<MoneyPocketService>(MoneyPocketService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should throw an error when fails to retrieve user', async () => {
      mockUserRepository.findOneBy.mockRejectedValue(
        new Error('cannot retrieve user'),
      );
      await expect(
        service.create(userId, mockCreateMoneyPocketDto),
      ).rejects.toThrow(InternalServerErrorException);

      expect(mockUserRepository.findOneBy).toHaveBeenCalledWith({
        id: userId,
      });
    });

    it('should throw an error when fails to find user', async () => {
      mockUserRepository.findOneBy.mockResolvedValue(null);

      await expect(
        service.create(userId, mockCreateMoneyPocketDto),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw an error when fails to save pocket', async () => {
      mockUserRepository.findOneBy.mockResolvedValue({ id: userId });
      mockMoneyPocketRepository.create.mockReturnValue({ id: 'createdPocket' });
      mockMoneyPocketRepository.save.mockRejectedValueOnce(
        new Error('cannot save element'),
      );

      await expect(
        service.create(userId, mockCreateMoneyPocketDto),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('should create the pocket for the given user and not echo the user back', async () => {
      mockUserRepository.findOneBy.mockResolvedValue({ id: userId });
      mockMoneyPocketRepository.create.mockReturnValue({ id: 'createdPocket' });
      mockMoneyPocketRepository.count.mockResolvedValue(3);
      mockMoneyPocketRepository.save.mockResolvedValue({
        id: 'savedPocket',
        user: { id: userId, email: 'secret@example.com' },
      });

      await expect(
        service.create(userId, mockCreateMoneyPocketDto),
      ).resolves.toEqual({ id: 'savedPocket' });

      expect(mockMoneyPocketRepository.create).toHaveBeenCalledWith({
        position: 3,
        balance: mockCreateMoneyPocketDto.startBalance,
        currency: mockCreateMoneyPocketDto.currency,
        name: mockCreateMoneyPocketDto.pocketName,
        type: mockCreateMoneyPocketDto.pocketType,
        iconUrl: mockCreateMoneyPocketDto.iconUrl,
        groupName: null,
        creditLimit: null,
        goalAmount: null,
        goalDeadline: null,
        loanAmount: null,
        user: { id: userId },
      });
    });
  });

  describe('findAll', () => {
    it("should only query the user's pockets", async () => {
      mockMoneyPocketRepository.find.mockResolvedValue([{ id: 'p1' }]);

      await expect(service.findAll(userId)).resolves.toEqual([{ id: 'p1' }]);
      expect(mockMoneyPocketRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { user: { id: userId } } }),
      );
    });
  });

  describe('reorder', () => {
    it('should save each position and group in one transaction', async () => {
      mockMoneyPocketRepository.find.mockResolvedValue([
        { id: 'p1' },
        { id: 'p2' },
      ]);

      await service.reorder(userId, {
        pockets: [
          { id: 'p2', groupName: ' OTP ' },
          { id: 'p1', groupName: null },
        ],
      });

      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
      expect(mockManager.update).toHaveBeenNthCalledWith(
        1,
        MoneyPocket,
        { id: 'p2' },
        { position: 0, groupName: 'OTP' },
      );
      expect(mockManager.update).toHaveBeenNthCalledWith(
        2,
        MoneyPocket,
        { id: 'p1' },
        { position: 1, groupName: null },
      );
    });

    it("should refuse another user's account or a repeated one", async () => {
      mockMoneyPocketRepository.find.mockResolvedValue([{ id: 'p1' }]);

      await expect(
        service.reorder(userId, { pockets: [{ id: 'other' }] }),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.reorder(userId, { pockets: [{ id: 'p1' }, { id: 'p1' }] }),
      ).rejects.toThrow(BadRequestException);
      expect(mockManager.update).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    const expectedQuery = {
      where: { id: 'pocketId', user: { id: userId } },
      relations: ['transactions', 'recurringTransactions'],
    };

    it('should throw an error if there is an error while retieving the entity', async () => {
      mockMoneyPocketRepository.findOne.mockRejectedValue(
        new Error('error while searching'),
      );

      await expect(service.findOne(userId, 'pocketId')).rejects.toThrow(
        InternalServerErrorException,
      );
      expect(mockMoneyPocketRepository.findOne).toHaveBeenCalledWith(
        expectedQuery,
      );
    });

    it('should throw not found if the pocket does not exist or belongs to someone else', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne(userId, 'pocketId')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockMoneyPocketRepository.findOne).toHaveBeenCalledWith(
        expectedQuery,
      );
    });

    it('should return the money pocket', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'foundPocket',
      });

      await expect(service.findOne(userId, 'pocketId')).resolves.toEqual({
        id: 'foundPocket',
      });
    });
  });

  describe('create with type-specific fields', () => {
    it('should keep only the fields that belong to the pocket type', async () => {
      mockUserRepository.findOneBy.mockResolvedValue({ id: userId });
      mockMoneyPocketRepository.create.mockReturnValue({});
      mockMoneyPocketRepository.save.mockResolvedValue({});

      await service.create(userId, {
        ...mockCreateMoneyPocketDto,
        pocketType: PocketType.SAVINGS,
        goalAmount: 5000,
        goalDeadline: '2027-06-30',
        creditLimit: 1000,
      });

      expect(mockMoneyPocketRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          type: PocketType.SAVINGS,
          goalAmount: 5000,
          goalDeadline: '2027-06-30',
          creditLimit: null,
          loanAmount: null,
        }),
      );
    });
  });

  describe('update', () => {
    const mockUpdatePocketDto = {
      updatedBalance: 200,
      pocketName: 'Sandor',
      pocketType: PocketType.CREDIT_CARD,
      iconUrl: 'sajt.com',
      creditLimit: 1500,
    };

    beforeAll(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2024-01-01T00:00:00Z'));
    });

    afterAll(() => {
      jest.useRealTimers();
    });

    it('should throw an error if the adjustment transaction cannot be saved', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 300,
      });
      mockManager.create.mockReturnValue({ id: 'updateTransactionId' });
      mockManager.save.mockRejectedValueOnce(
        new Error('failed to save transaction'),
      );

      await expect(
        service.update(userId, 'pocketId', mockUpdatePocketDto),
      ).rejects.toThrow(InternalServerErrorException);
      expect(mockManager.increment).not.toHaveBeenCalled();
    });

    it('should record the difference as an adjustment and move the balance by it', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 300,
        name: 'SandorBefore',
        type: PocketType.CHECKING,
        transactions: [],
        recurringTransactions: [],
      });
      mockManager.create.mockReturnValue({ id: 'updateTransactionId' });
      mockManager.findOneByOrFail.mockResolvedValue({ id: 'updatedPocket' });

      await expect(
        service.update(userId, 'pocketId', mockUpdatePocketDto),
      ).resolves.toEqual({ id: 'updatedPocket' });

      expect(mockManager.create).toHaveBeenCalledWith(Transaction, {
        amount: -100,
        currency: 'EUR',
        name: 'User adjustment',
        vendorName: '',
        kind: TransactionKind.ADJUSTMENT,
        transactionTime: '2024-01-01T00:00:00.000Z',
        moneyPocket: { id: 'pocketId' },
      });
      expect(mockManager.save).toHaveBeenNthCalledWith(1, {
        id: 'updateTransactionId',
      });
      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: 'pocketId' },
        'balance',
        -100,
      );
      // Relations and the balance itself are not written back
      expect(mockManager.save).toHaveBeenNthCalledWith(2, MoneyPocket, {
        currency: 'EUR',
        iconUrl: 'sajt.com',
        id: 'pocketId',
        name: 'Sandor',
        type: PocketType.CREDIT_CARD,
        creditLimit: 1500,
        goalAmount: null,
        goalDeadline: null,
        loanAmount: null,
      });
    });

    it('should round the adjustment to cents', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 0.1,
        type: PocketType.CHECKING,
      });
      mockManager.create.mockReturnValue({});

      await service.update(userId, 'pocketId', { updatedBalance: 0.3 });

      expect(mockManager.create).toHaveBeenCalledWith(
        Transaction,
        expect.objectContaining({ amount: 0.2 }),
      );
    });

    it('should allow setting the balance to zero', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 50,
        type: PocketType.CHECKING,
      });
      mockManager.create.mockReturnValue({});

      await service.update(userId, 'pocketId', { updatedBalance: 0 });

      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: 'pocketId' },
        'balance',
        -50,
      );
    });

    it('should not create an adjustment when the balance is unchanged', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 50,
        type: PocketType.CHECKING,
      });

      await service.update(userId, 'pocketId', {
        updatedBalance: 50,
        pocketName: 'Renamed',
      });

      expect(mockManager.create).not.toHaveBeenCalled();
      expect(mockManager.increment).not.toHaveBeenCalled();
      expect(mockManager.save).toHaveBeenCalledTimes(1);
    });

    it('should clear a field sent as null and keep fields not sent', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 50,
        type: PocketType.SAVINGS,
        goalAmount: 1000,
        goalDeadline: '2027-01-01',
      });

      await service.update(userId, 'pocketId', { goalDeadline: null });

      expect(mockManager.save).toHaveBeenCalledWith(
        MoneyPocket,
        expect.objectContaining({ goalAmount: 1000, goalDeadline: null }),
      );
    });

    it('should drop savings fields when the type changes away from savings', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 50,
        type: PocketType.SAVINGS,
        goalAmount: 1000,
        goalDeadline: '2027-01-01',
      });

      await service.update(userId, 'pocketId', { pocketType: PocketType.CASH });

      expect(mockManager.save).toHaveBeenCalledWith(
        MoneyPocket,
        expect.objectContaining({
          type: PocketType.CASH,
          goalAmount: null,
          goalDeadline: null,
        }),
      );
    });
  });

  describe('getNetWorth', () => {
    const pockets = [
      {
        id: 'p1',
        name: 'Main',
        type: PocketType.CHECKING,
        currency: 'HUF',
        balance: 200000,
      },
      {
        id: 'p2',
        name: 'Savings',
        type: PocketType.SAVINGS,
        currency: 'EUR',
        balance: 1000,
      },
      {
        id: 'p3',
        name: 'Visa',
        type: PocketType.CREDIT_CARD,
        currency: 'EUR',
        balance: -250.5,
      },
    ];

    beforeEach(() => {
      mockUserRepository.findOneBy.mockResolvedValue({
        id: userId,
        baseCurrency: 'EUR',
      });
      mockMoneyPocketRepository.find.mockResolvedValue(pockets);
    });

    it('should convert every pocket to the base currency and add them up', async () => {
      mockExchangeRateService.getRates.mockResolvedValue(rates);

      const netWorth = await service.getNetWorth(userId);

      expect(netWorth).toEqual(
        expect.objectContaining({
          baseCurrency: 'EUR',
          // 200000 HUF / 400 = 500 EUR
          total: 1249.5,
          assets: 1500,
          liabilities: -250.5,
          ratesDate: '2024-01-01',
          unconvertedCurrencies: [],
        }),
      );
      expect(netWorth.byCurrency).toEqual([
        { currency: 'HUF', balance: 200000 },
        { currency: 'EUR', balance: 749.5 },
      ]);
      expect(netWorth.byType).toEqual(
        expect.arrayContaining([
          { type: PocketType.CHECKING, total: 500 },
          { type: PocketType.CREDIT_CARD, total: -250.5 },
        ]),
      );
    });

    it('should still total base-currency pockets when rates are unavailable', async () => {
      mockExchangeRateService.getRates.mockResolvedValue(null);

      const netWorth = await service.getNetWorth(userId);

      expect(netWorth.total).toBe(749.5);
      expect(netWorth.ratesDate).toBeNull();
      expect(netWorth.unconvertedCurrencies).toEqual(['HUF']);
      expect(netWorth.pockets[0].convertedBalance).toBeNull();
    });

    it('should report currencies the rates do not cover', async () => {
      mockExchangeRateService.getRates.mockResolvedValue(rates);
      mockMoneyPocketRepository.find.mockResolvedValue([
        ...pockets,
        {
          id: 'p4',
          name: 'Dinars',
          type: PocketType.CASH,
          currency: 'RSD',
          balance: 1000,
        },
      ]);

      const netWorth = await service.getNetWorth(userId);

      expect(netWorth.unconvertedCurrencies).toEqual(['RSD']);
      expect(netWorth.total).toBe(1249.5);
    });
  });

  describe('remove', () => {
    it('should throw an error if there is an error while deleting the entity', async () => {
      mockMoneyPocketRepository.softRemove.mockRejectedValue(
        new Error('cannot delete element'),
      );
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketToRemove',
      });

      await expect(service.remove(userId, 'pocketId')).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should return the deleted money pocket', async () => {
      mockMoneyPocketRepository.softRemove.mockResolvedValue({
        id: 'deletedPocketId',
      });
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketToRemove',
      });

      await expect(service.remove(userId, 'pocketId')).resolves.toEqual({
        id: 'deletedPocketId',
      });
      expect(mockMoneyPocketRepository.softRemove).toHaveBeenCalledWith({
        id: 'pocketToRemove',
      });
    });
  });
});
