import { Test, TestingModule } from '@nestjs/testing';
import { TransactionController } from './transaction.controller';
import { TransactionService } from './transaction.service';

describe('TransactionController', () => {
  let controller: TransactionController;
  const mockTransactionService = {
    createTransaction: jest.fn(),
    getTransactions: jest.fn(),
    getTransactionById: jest.fn(),
    updateTransaction: jest.fn(),
    deleteTransaction: jest.fn(),
  };
  const user = { userId: 'user-1', email: 'a@b.c' };

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TransactionController],
      providers: [
        { provide: TransactionService, useValue: mockTransactionService },
      ],
    }).compile();

    controller = module.get(TransactionController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should pass the logged-in user to every service call', async () => {
    const dto = {
      amount: -5,
      transactionName: 'Coffee',
      transactionTime: '2024-01-10T12:00:00.000Z',
      moneyPocketId: 'pocket-1',
    };

    await controller.createTransaction(user, dto);
    await controller.getTransactions(user);
    await controller.getTransactionById(user, 'tx-1');
    await controller.updateTransaction(user, 'tx-1', { amount: -6 });
    await controller.removeTransaction(user, 'tx-1');

    expect(mockTransactionService.createTransaction).toHaveBeenCalledWith(
      'user-1',
      dto,
    );
    expect(mockTransactionService.getTransactions).toHaveBeenCalledWith(
      'user-1',
    );
    expect(mockTransactionService.getTransactionById).toHaveBeenCalledWith(
      'user-1',
      'tx-1',
    );
    expect(mockTransactionService.updateTransaction).toHaveBeenCalledWith(
      'user-1',
      'tx-1',
      { amount: -6 },
    );
    expect(mockTransactionService.deleteTransaction).toHaveBeenCalledWith(
      'user-1',
      'tx-1',
    );
  });
});
