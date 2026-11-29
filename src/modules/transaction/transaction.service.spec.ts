import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { TransactionService } from './transaction.service';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { CategoryService } from 'src/modules/category/category.service';
import { Receipt } from 'src/database/typeorm-entities/receipt.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { TransferService } from './transfer.service';

describe('TransactionService', () => {
  let service: TransactionService;
  const userId = 'user-1';

  const mockTransactionRepository = {
    findOne: jest.fn(),
    find: jest.fn(),
  };
  const mockMoneyPocketRepository = {
    findOneBy: jest.fn(),
  };
  const mockCategoryService = {
    resolveForTransaction: jest.fn(
      (_userId: string, categoryId: string | null | undefined) =>
        Promise.resolve(
          categoryId === undefined
            ? undefined
            : categoryId === null
              ? null
              : { id: categoryId },
        ),
    ),
  };
  const mockManager = {
    createQueryBuilder: jest.fn(() => {
      const qb = {
        update: () => qb,
        set: () => qb,
        where: () => qb,
        andWhere: () => qb,
        execute: receiptUpdate.execute,
      };
      return qb;
    }),
    create: jest.fn(),
    save: jest.fn(),
    softRemove: jest.fn(),
    increment: jest.fn(),
  };
  const mockDataSource = {
    transaction: jest.fn(
      (work: (manager: typeof mockManager) => Promise<unknown>) =>
        work(mockManager),
    ),
  };

  const mockTransferService = { deleteTransfer: jest.fn() };
  const mockReceiptRepository = { findOneBy: jest.fn() };
  const receiptUpdate = { execute: jest.fn() };

  const pocket = { id: 'pocket-1', currency: 'EUR', balance: 100 };
  const createDto = {
    amount: -12.49,
    transactionName: 'Lunch',
    vendorName: 'Bistro',
    transactionTime: '2024-01-10T12:00:00.000Z',
    moneyPocketId: 'pocket-1',
  };

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionService,
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockTransactionRepository,
        },
        {
          provide: getRepositoryToken(MoneyPocket),
          useValue: mockMoneyPocketRepository,
        },
        { provide: CategoryService, useValue: mockCategoryService },
        {
          provide: getRepositoryToken(Receipt),
          useValue: mockReceiptRepository,
        },
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: TransferService, useValue: mockTransferService },
      ],
    }).compile();

    service = module.get(TransactionService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockManager.create.mockImplementation(
      (_entity: unknown, fields: object) => fields,
    );
    mockManager.save.mockImplementation((entity: object) =>
      Promise.resolve({ id: 'tx-1', ...entity }),
    );
    mockManager.softRemove.mockImplementation((entity: object) =>
      Promise.resolve(entity),
    );
  });

  describe('createTransaction', () => {
    it("should look the pocket up within the user's own pockets", async () => {
      mockMoneyPocketRepository.findOneBy.mockResolvedValue(null);

      await expect(
        service.createTransaction(userId, createDto),
      ).rejects.toThrow(BadRequestException);
      expect(mockMoneyPocketRepository.findOneBy).toHaveBeenCalledWith({
        id: 'pocket-1',
        user: { id: userId },
      });
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should save the transaction and move the pocket balance by its amount', async () => {
      mockMoneyPocketRepository.findOneBy.mockResolvedValue(pocket);

      const result = await service.createTransaction(userId, createDto);

      expect(mockManager.create).toHaveBeenCalledWith(Transaction, {
        amount: -12.49,
        currency: 'EUR',
        name: 'Lunch',
        vendorName: 'Bistro',
        kind: TransactionKind.REGULAR,
        transactionTime: '2024-01-10T12:00:00.000Z',
        moneyPocket: { id: 'pocket-1' },
        category: null,
      });
      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: 'pocket-1' },
        'balance',
        -12.49,
      );
      expect(result).toEqual(expect.objectContaining({ id: 'tx-1' }));
      expect(mockCategoryService.resolveForTransaction).toHaveBeenCalledWith(
        userId,
        undefined,
      );
    });

    it('should file the transaction under a category the user owns', async () => {
      mockMoneyPocketRepository.findOneBy.mockResolvedValue(pocket);

      await service.createTransaction(userId, {
        ...createDto,
        categoryId: 'category-1',
      });

      expect(mockCategoryService.resolveForTransaction).toHaveBeenCalledWith(
        userId,
        'category-1',
      );
      expect(mockManager.create).toHaveBeenCalledWith(
        Transaction,
        expect.objectContaining({ category: { id: 'category-1' } }),
      );
    });

    it('should attach a scanned receipt the user owns', async () => {
      mockMoneyPocketRepository.findOneBy.mockResolvedValue(pocket);
      mockReceiptRepository.findOneBy.mockResolvedValue({ id: 'receipt-1' });
      receiptUpdate.execute.mockResolvedValue({ affected: 1 });

      await service.createTransaction(userId, {
        ...createDto,
        receiptId: 'receipt-1',
      });

      expect(mockReceiptRepository.findOneBy).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'receipt-1', user: { id: userId } }),
      );
      expect(receiptUpdate.execute).toHaveBeenCalled();
    });

    it("should reject a receipt that isn't the user's or is already used", async () => {
      mockMoneyPocketRepository.findOneBy.mockResolvedValue(pocket);
      mockReceiptRepository.findOneBy.mockResolvedValue(null);

      await expect(
        service.createTransaction(userId, {
          ...createDto,
          receiptId: 'receipt-1',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should roll back if the receipt was attached in the meantime', async () => {
      mockMoneyPocketRepository.findOneBy.mockResolvedValue(pocket);
      mockReceiptRepository.findOneBy.mockResolvedValue({ id: 'receipt-1' });
      receiptUpdate.execute.mockResolvedValue({ affected: 0 });

      await expect(
        service.createTransaction(userId, {
          ...createDto,
          receiptId: 'receipt-1',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should default a missing vendor name to an empty string', async () => {
      mockMoneyPocketRepository.findOneBy.mockResolvedValue(pocket);
      const withoutVendor: Partial<typeof createDto> = { ...createDto };
      delete withoutVendor.vendorName;

      await service.createTransaction(
        userId,
        withoutVendor as typeof createDto,
      );

      expect(mockManager.create).toHaveBeenCalledWith(
        Transaction,
        expect.objectContaining({ vendorName: '' }),
      );
    });

    it('should wrap save failures and leave the balance untouched', async () => {
      mockMoneyPocketRepository.findOneBy.mockResolvedValue(pocket);
      mockManager.save.mockRejectedValueOnce(new Error('db down'));

      await expect(
        service.createTransaction(userId, createDto),
      ).rejects.toThrow(InternalServerErrorException);
      expect(mockManager.increment).not.toHaveBeenCalled();
    });
  });

  describe('getTransactionById', () => {
    it("should only find transactions in the user's pockets", async () => {
      mockTransactionRepository.findOne.mockResolvedValue(null);

      await expect(service.getTransactionById(userId, 'tx-1')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockTransactionRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'tx-1', moneyPocket: { user: { id: userId } } },
        }),
      );
    });
  });

  describe('getTransactions', () => {
    it("should only list the user's transactions", async () => {
      mockTransactionRepository.find.mockResolvedValue([]);

      await service.getTransactions(userId);
      expect(mockTransactionRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { moneyPocket: { user: { id: userId } } },
        }),
      );
    });
  });

  describe('updateTransaction', () => {
    const existing = () => ({
      id: 'tx-1',
      amount: -12.49,
      name: 'Lunch',
      vendorName: 'Bistro',
      transactionTime: '2024-01-10T12:00:00.000Z',
      moneyPocket: { id: 'pocket-1' },
    });

    it('should move the balance by the difference when the amount changes', async () => {
      mockTransactionRepository.findOne.mockResolvedValue(existing());

      await service.updateTransaction(userId, 'tx-1', { amount: -20 });

      expect(mockManager.save).toHaveBeenCalledWith(
        expect.objectContaining({ amount: -20 }),
      );
      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: 'pocket-1' },
        'balance',
        -7.51,
      );
    });

    it('should not touch the balance when the amount is unchanged', async () => {
      mockTransactionRepository.findOne.mockResolvedValue(existing());

      await service.updateTransaction(userId, 'tx-1', {
        transactionName: 'Dinner',
      });

      expect(mockManager.save).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Dinner', amount: -12.49 }),
      );
      expect(mockManager.increment).not.toHaveBeenCalled();
    });

    it('should refuse to change the amount of a transfer leg', async () => {
      mockTransactionRepository.findOne.mockResolvedValue({
        ...existing(),
        kind: TransactionKind.TRANSFER,
        transferId: 'transfer-1',
      });

      await expect(
        service.updateTransaction(userId, 'tx-1', { amount: -5 }),
      ).rejects.toThrow(BadRequestException);
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should change or clear the category', async () => {
      mockTransactionRepository.findOne.mockResolvedValue({
        ...existing(),
        category: { id: 'old' },
      });

      await service.updateTransaction(userId, 'tx-1', { categoryId: null });

      expect(mockManager.save).toHaveBeenCalledWith(
        expect.objectContaining({ category: null }),
      );
    });

    it('should accept an amount of zero', async () => {
      mockTransactionRepository.findOne.mockResolvedValue(existing());

      await service.updateTransaction(userId, 'tx-1', { amount: 0 });

      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: 'pocket-1' },
        'balance',
        12.49,
      );
    });
  });

  describe('deleteTransaction', () => {
    it('should soft-delete the transaction and reverse its amount on the balance', async () => {
      mockTransactionRepository.findOne.mockResolvedValue({
        id: 'tx-1',
        amount: -12.49,
        moneyPocket: { id: 'pocket-1' },
      });

      await service.deleteTransaction(userId, 'tx-1');

      expect(mockManager.softRemove).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'tx-1' }),
      );
      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: 'pocket-1' },
        'balance',
        12.49,
      );
    });

    it('should delete the whole transfer when deleting one of its legs', async () => {
      mockTransactionRepository.findOne.mockResolvedValue({
        id: 'tx-1',
        amount: -50,
        kind: TransactionKind.TRANSFER,
        transferId: 'transfer-1',
        moneyPocket: { id: 'pocket-1' },
      });
      mockTransferService.deleteTransfer.mockResolvedValue([]);

      await service.deleteTransaction(userId, 'tx-1');

      expect(mockTransferService.deleteTransfer).toHaveBeenCalledWith(
        userId,
        'transfer-1',
      );
      expect(mockManager.softRemove).not.toHaveBeenCalled();
    });

    it("should refuse to delete another user's transaction", async () => {
      mockTransactionRepository.findOne.mockResolvedValue(null);

      await expect(service.deleteTransaction(userId, 'tx-1')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockManager.softRemove).not.toHaveBeenCalled();
    });
  });
});
