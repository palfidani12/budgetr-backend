import { Test, TestingModule } from '@nestjs/testing';
import { MoneyPocketService } from './money-pocket.service';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import {
  InternalServerErrorException,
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
  };
  const mockUserRepository = {
    findOneBy: jest.fn(),
  };
  const mockManager = {
    create: jest.fn(),
    save: jest.fn(),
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
    pocketType: 'bankAccount',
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
      mockMoneyPocketRepository.save.mockResolvedValue({
        id: 'savedPocket',
        user: { id: userId, email: 'secret@example.com' },
      });

      await expect(
        service.create(userId, mockCreateMoneyPocketDto),
      ).resolves.toEqual({ id: 'savedPocket' });

      expect(mockMoneyPocketRepository.create).toHaveBeenCalledWith({
        balance: mockCreateMoneyPocketDto.startBalance,
        currency: mockCreateMoneyPocketDto.currency,
        name: mockCreateMoneyPocketDto.pocketName,
        type: mockCreateMoneyPocketDto.pocketType,
        iconUrl: mockCreateMoneyPocketDto.iconUrl,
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

  describe('update', () => {
    const mockUpdatePocketDto = {
      updatedBalance: 200,
      pocketName: 'Sandor',
      pocketType: 'credit',
      iconUrl: 'sajt.com',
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
    });

    it('should record the difference as an adjustment transaction and save the pocket', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 300,
        name: 'SandorBefore',
        transactions: [],
        recurringTransactions: [],
      });
      mockManager.create.mockReturnValue({ id: 'updateTransactionId' });
      mockManager.save
        .mockResolvedValueOnce({ id: 'transactionId' })
        .mockResolvedValueOnce({ id: 'updatedPocket' });

      await expect(
        service.update(userId, 'pocketId', mockUpdatePocketDto),
      ).resolves.toEqual({ id: 'updatedPocket' });

      expect(mockManager.create).toHaveBeenCalledWith(Transaction, {
        amount: -100,
        currency: 'EUR',
        name: 'User adjustment',
        vendorName: '',
        transactionTime: '2024-01-01T00:00:00.000Z',
        moneyPocket: { id: 'pocketId' },
      });
      expect(mockManager.save).toHaveBeenNthCalledWith(1, {
        id: 'updateTransactionId',
      });
      // Loaded relations are stripped so they aren't re-saved
      expect(mockManager.save).toHaveBeenNthCalledWith(2, MoneyPocket, {
        balance: 200,
        currency: 'EUR',
        iconUrl: 'sajt.com',
        id: 'pocketId',
        name: 'Sandor',
        type: 'credit',
      });
    });

    it('should round the adjustment to cents', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 0.1,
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
      });
      mockManager.create.mockReturnValue({});

      await service.update(userId, 'pocketId', { updatedBalance: 0 });

      expect(mockManager.create).toHaveBeenCalledWith(
        Transaction,
        expect.objectContaining({ amount: -50 }),
      );
      expect(mockManager.save).toHaveBeenLastCalledWith(
        MoneyPocket,
        expect.objectContaining({ balance: 0 }),
      );
    });

    it('should not create an adjustment when the balance is unchanged', async () => {
      mockMoneyPocketRepository.findOne.mockResolvedValue({
        id: 'pocketId',
        currency: 'EUR',
        balance: 50,
      });

      await service.update(userId, 'pocketId', {
        updatedBalance: 50,
        pocketName: 'Renamed',
      });

      expect(mockManager.create).not.toHaveBeenCalled();
      expect(mockManager.save).toHaveBeenCalledTimes(1);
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
