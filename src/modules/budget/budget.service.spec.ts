import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Budget } from 'src/database/typeorm-entities/budget.entity';
import { CategoryKind } from 'src/database/enums/category-kind.enum';
import { CategoryService } from 'src/modules/category/category.service';
import { BudgetService } from './budget.service';

describe('BudgetService', () => {
  let service: BudgetService;
  const userId = 'user-1';
  const budgetRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn((fields: object) => fields),
    save: jest.fn((fields: object) => Promise.resolve({ id: 'b1', ...fields })),
    softRemove: jest.fn(),
  };
  const categoryService = {
    findAssignable: jest.fn(),
    spendingByCategory: jest.fn(),
  };
  const category = (id: string, name: string) => ({
    id,
    name,
    icon: '•',
    color: '#000000',
    kind: CategoryKind.EXPENSE,
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        BudgetService,
        { provide: getRepositoryToken(Budget), useValue: budgetRepository },
        { provide: CategoryService, useValue: categoryService },
      ],
    }).compile();
    service = module.get(BudgetService);
  });

  beforeEach(() => jest.clearAllMocks());

  describe('create', () => {
    it('should only budget spending categories', async () => {
      categoryService.findAssignable.mockResolvedValue({
        ...category('salary', 'Salary'),
        kind: CategoryKind.INCOME,
      });

      await expect(
        service.create(userId, { categoryId: 'salary', amount: 100 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow one budget per category', async () => {
      categoryService.findAssignable.mockResolvedValue(
        category('food', 'Food'),
      );
      budgetRepository.findOneBy.mockResolvedValue({ id: 'existing' });

      await expect(
        service.create(userId, { categoryId: 'food', amount: 100 }),
      ).rejects.toThrow(ConflictException);
    });

    it('should default the alert to 80%', async () => {
      categoryService.findAssignable.mockResolvedValue(
        category('food', 'Food'),
      );
      budgetRepository.findOneBy.mockResolvedValue(null);

      await expect(
        service.create(userId, { categoryId: 'food', amount: 400 }),
      ).resolves.toEqual(
        expect.objectContaining({
          categoryId: 'food',
          amount: 400,
          alertPercent: 80,
        }),
      );
    });
  });

  describe('status', () => {
    it('should compare spending with each budget, including subcategory budgets', async () => {
      budgetRepository.find.mockResolvedValue([
        {
          id: 'b-food',
          amount: 400,
          alertPercent: 80,
          category: category('food', 'Food'),
        },
        {
          id: 'b-coffee',
          amount: 30,
          alertPercent: 80,
          category: category('coffee', 'Coffee'),
        },
        {
          id: 'b-travel',
          amount: 500,
          alertPercent: 80,
          category: category('travel', 'Travel'),
        },
        {
          id: 'b-fun',
          amount: 100,
          alertPercent: 50,
          category: category('fun', 'Fun'),
        },
      ]);
      categoryService.spendingByCategory.mockResolvedValue({
        baseCurrency: 'EUR',
        unconvertedCurrencies: [],
        expenses: [
          {
            categoryId: 'food',
            total: 340,
            children: [
              { categoryId: 'food', total: 10 }, // filed on the parent itself
              { categoryId: 'groceries', total: 290 },
              { categoryId: 'coffee', total: 40 },
            ],
          },
          {
            categoryId: 'fun',
            total: 60,
            children: [{ categoryId: 'fun', total: 60 }],
          },
        ],
      });

      const { budgets } = await service.status(userId, 'from', 'to');
      const byId = Object.fromEntries(budgets.map((b) => [b.id, b]));

      expect(byId['b-food']).toEqual(
        expect.objectContaining({
          spent: 340,
          remaining: 60,
          percent: 85,
          status: 'warning',
        }),
      );
      expect(byId['b-coffee']).toEqual(
        expect.objectContaining({ spent: 40, remaining: -10, status: 'over' }),
      );
      expect(byId['b-travel']).toEqual(
        expect.objectContaining({ spent: 0, percent: 0, status: 'ok' }),
      );
      // Custom alert threshold
      expect(byId['b-fun'].status).toBe('warning');
    });
  });
});
