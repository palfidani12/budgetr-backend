import { Test, TestingModule } from '@nestjs/testing';
import { In } from 'typeorm';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { TransferService } from './transfer.service';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { ExchangeRateService } from 'src/modules/exchange-rate/exchange-rate.service';

describe('TransferService', () => {
  let service: TransferService;
  const userId = 'user-1';
  const checking = {
    id: '00000000-0000-0000-0000-00000000000a',
    name: 'Checking',
    currency: 'EUR',
  };
  const savings = {
    id: '00000000-0000-0000-0000-00000000000b',
    name: 'Savings',
    currency: 'EUR',
  };
  const forint = {
    id: '00000000-0000-0000-0000-00000000000c',
    name: 'Forint',
    currency: 'HUF',
  };

  const mockMoneyPocketRepository = { findBy: jest.fn() };
  const mockTransactionRepository = { find: jest.fn(), update: jest.fn() };
  const mockExchangeRateService = {
    getRates: jest.fn(),
    ratesForDays: jest.fn(async () => {
      const rates = (await mockExchangeRateService.getRates()) as unknown;
      return () => rates;
    }),
    convert: jest.fn((amount: number) => amount / 366),
  };
  const mockManager = {
    create: jest.fn(),
    save: jest.fn(),
    increment: jest.fn(),
    softRemove: jest.fn(),
    update: jest.fn(),
  };
  const mockDataSource = {
    transaction: jest.fn(
      (work: (manager: typeof mockManager) => Promise<unknown>) =>
        work(mockManager),
    ),
  };

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransferService,
        {
          provide: getRepositoryToken(MoneyPocket),
          useValue: mockMoneyPocketRepository,
        },
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockTransactionRepository,
        },
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: ExchangeRateService, useValue: mockExchangeRateService },
      ],
    }).compile();

    service = module.get(TransferService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockManager.create.mockImplementation(
      (_entity: unknown, fields: object) => fields,
    );
    mockManager.save.mockImplementation((entity: object) =>
      Promise.resolve(entity),
    );
    mockManager.softRemove.mockImplementation((entity: object) =>
      Promise.resolve(entity),
    );
  });

  describe('createTransfer', () => {
    it('should reject transferring to the same pocket', async () => {
      await expect(
        service.createTransfer(userId, {
          fromPocketId: checking.id,
          toPocketId: checking.id,
          amount: 10,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockMoneyPocketRepository.findBy).not.toHaveBeenCalled();
    });

    it("should reject pockets that aren't the user's", async () => {
      // Only one of the two ids belongs to this user
      mockMoneyPocketRepository.findBy.mockResolvedValue([checking]);

      await expect(
        service.createTransfer(userId, {
          fromPocketId: checking.id,
          toPocketId: savings.id,
          amount: 10,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockMoneyPocketRepository.findBy).toHaveBeenCalledWith(
        expect.objectContaining({ user: { id: userId } }),
      );
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should create two linked legs and move both balances', async () => {
      mockMoneyPocketRepository.findBy.mockResolvedValue([checking, savings]);

      const transfer = await service.createTransfer(userId, {
        fromPocketId: checking.id,
        toPocketId: savings.id,
        amount: 150.25,
        transactionTime: '2024-01-10T12:00:00.000Z',
      });

      expect(transfer.outgoing).toEqual(
        expect.objectContaining({
          amount: -150.25,
          currency: 'EUR',
          name: 'Transfer to Savings',
          kind: TransactionKind.TRANSFER,
          transferId: transfer.transferId,
          moneyPocket: { id: checking.id },
        }),
      );
      expect(transfer.incoming).toEqual(
        expect.objectContaining({
          amount: 150.25,
          name: 'Transfer from Checking',
          kind: TransactionKind.TRANSFER,
          transferId: transfer.transferId,
          moneyPocket: { id: savings.id },
        }),
      );
      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: checking.id },
        'balance',
        -150.25,
      );
      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: savings.id },
        'balance',
        150.25,
      );
    });

    it('should use the note as both legs’ name when given', async () => {
      mockMoneyPocketRepository.findBy.mockResolvedValue([checking, savings]);

      const transfer = await service.createTransfer(userId, {
        fromPocketId: checking.id,
        toPocketId: savings.id,
        amount: 10,
        note: '  Holiday fund ',
      });

      expect(transfer.outgoing.name).toBe('Holiday fund');
      expect(transfer.incoming.name).toBe('Holiday fund');
    });

    it('should ignore receivedAmount between pockets of the same currency', async () => {
      mockMoneyPocketRepository.findBy.mockResolvedValue([checking, savings]);

      const transfer = await service.createTransfer(userId, {
        fromPocketId: checking.id,
        toPocketId: savings.id,
        amount: 10,
        receivedAmount: 999,
      });

      expect(transfer.incoming.amount).toBe(10);
    });

    it('should require receivedAmount between different currencies', async () => {
      mockMoneyPocketRepository.findBy.mockResolvedValue([checking, forint]);

      await expect(
        service.createTransfer(userId, {
          fromPocketId: checking.id,
          toPocketId: forint.id,
          amount: 100,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should credit receivedAmount in the destination currency', async () => {
      mockMoneyPocketRepository.findBy.mockResolvedValue([checking, forint]);

      const transfer = await service.createTransfer(userId, {
        fromPocketId: checking.id,
        toPocketId: forint.id,
        amount: 100,
        receivedAmount: 39500,
      });

      expect(transfer.outgoing).toEqual(
        expect.objectContaining({ amount: -100, currency: 'EUR' }),
      );
      expect(transfer.incoming).toEqual(
        expect.objectContaining({ amount: 39500, currency: 'HUF' }),
      );
      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: forint.id },
        'balance',
        39500,
      );
    });

    it('should wrap database failures', async () => {
      mockMoneyPocketRepository.findBy.mockResolvedValue([checking, savings]);
      mockManager.save.mockRejectedValueOnce(new Error('db down'));

      await expect(
        service.createTransfer(userId, {
          fromPocketId: checking.id,
          toPocketId: savings.id,
          amount: 10,
        }),
      ).rejects.toThrow(InternalServerErrorException);
      expect(mockManager.increment).not.toHaveBeenCalled();
    });
  });

  describe('deleteTransfer', () => {
    it("should not find another user's transfer", async () => {
      mockTransactionRepository.find.mockResolvedValue([]);

      await expect(
        service.deleteTransfer(userId, 'transfer-1'),
      ).rejects.toThrow(NotFoundException);
      expect(mockTransactionRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            transferId: 'transfer-1',
            moneyPocket: { user: { id: userId } },
          },
        }),
      );
    });

    it('should remove both legs and reverse both balances', async () => {
      const legs = [
        { id: 'out', amount: -100, moneyPocket: { id: checking.id } },
        { id: 'in', amount: 39500, moneyPocket: { id: forint.id } },
      ];
      mockTransactionRepository.find.mockResolvedValue(legs);

      await service.deleteTransfer(userId, 'transfer-1');

      expect(mockManager.softRemove).toHaveBeenCalledWith(legs);
      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: checking.id },
        'balance',
        100,
      );
      expect(mockManager.increment).toHaveBeenCalledWith(
        MoneyPocket,
        { id: forint.id },
        'balance',
        -39500,
      );
    });
  });

  describe('suggestTransfers', () => {
    it('pairs regular transactions across pockets using the rates', async () => {
      mockExchangeRateService.getRates.mockResolvedValue({
        date: '2026-11-30',
        rates: {},
      });
      mockTransactionRepository.find.mockResolvedValueOnce([
        {
          id: 'out',
          amount: -36600,
          transactionTime: '2026-08-06T10:00:00Z',
          moneyPocket: forint,
        },
        {
          id: 'in',
          amount: 100,
          transactionTime: '2026-08-06T10:00:00Z',
          moneyPocket: checking,
        },
      ]);
      mockTransactionRepository.find.mockResolvedValueOnce([]);

      await expect(service.suggestTransfers(userId)).resolves.toEqual({
        ratesDate: '2026-11-30',
        pairs: [{ outgoingId: 'out', incomingId: 'in' }],
      });
    });
  });

  describe('linkTransfers', () => {
    const pair = { outgoingId: 'out', incomingId: 'in' };
    const found = (outPocket = forint) => [
      { id: 'out', amount: -36600, moneyPocket: outPocket },
      { id: 'in', amount: 100, moneyPocket: checking },
    ];

    it('marks both as one transfer without touching balances', async () => {
      mockTransactionRepository.find.mockResolvedValue(found());

      await expect(service.linkTransfers(userId, [pair])).resolves.toEqual({
        linked: 1,
      });

      const [[, where, changes]] = mockManager.update.mock.calls as [
        [
          unknown,
          { id: unknown },
          { kind: string; transferId: string; category: null },
        ],
      ];
      expect(where.id).toEqual(In(['out', 'in']));
      expect(changes.kind).toBe(TransactionKind.TRANSFER);
      expect(changes.transferId).toEqual(expect.any(String));
      expect(changes.category).toBeNull();
      expect(mockManager.increment).not.toHaveBeenCalled();
    });

    it('can pair a regular transaction with a lone side marked as a transfer on import', async () => {
      mockTransactionRepository.find
        .mockResolvedValueOnce([found()[0]])
        .mockResolvedValueOnce([
          { ...found()[1], kind: TransactionKind.TRANSFER, transferId: 'lone' },
          { id: 'paired-a', transferId: 'both', moneyPocket: checking },
          { id: 'paired-b', transferId: 'both', moneyPocket: forint },
        ]);

      await expect(service.linkTransfers(userId, [pair])).resolves.toEqual({
        linked: 1,
      });
    });

    it('refuses missing transactions, reused ones and same-account pairs', async () => {
      mockTransactionRepository.find.mockResolvedValue([found()[0]]);
      await expect(service.linkTransfers(userId, [pair])).rejects.toThrow(
        NotFoundException,
      );

      await expect(
        service.linkTransfers(userId, [
          pair,
          { outgoingId: 'out', incomingId: 'other' },
        ]),
      ).rejects.toThrow(BadRequestException);

      mockTransactionRepository.find.mockResolvedValue(found(checking));
      await expect(service.linkTransfers(userId, [pair])).rejects.toThrow(
        BadRequestException,
      );
      expect(mockManager.update).not.toHaveBeenCalled();
    });
  });

  describe('unlinkTransfer', () => {
    it('turns both legs back into regular transactions', async () => {
      mockTransactionRepository.find.mockResolvedValue([
        { id: 'a' },
        { id: 'b' },
      ]);

      await service.unlinkTransfer(userId, 'transfer-1');

      expect(mockTransactionRepository.update).toHaveBeenCalledWith(
        { id: In(['a', 'b']) },
        { kind: TransactionKind.REGULAR, transferId: null },
      );
    });
  });
});
