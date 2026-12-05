import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CategoryService } from './category.service';
import { TransactionCategory } from 'src/database/typeorm-entities/transaction-category.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { CategoryKind } from 'src/database/enums/category-kind.enum';
import { ExchangeRateService } from 'src/modules/exchange-rate/exchange-rate.service';
import { DEFAULT_CATEGORIES } from './default-categories';

/** A chainable stand-in for TypeORM's SelectQueryBuilder. */
const queryBuilder = (result: {
  rows?: unknown[];
  one?: unknown;
  many?: unknown[];
}) => {
  const qb: Record<string, jest.Mock> = {};
  for (const method of [
    'innerJoin',
    'leftJoin',
    'innerJoinAndSelect',
    'leftJoinAndSelect',
    'select',
    'addSelect',
    'where',
    'andWhere',
    'groupBy',
    'addGroupBy',
    'orderBy',
    'take',
  ]) {
    qb[method] = jest.fn(() => qb);
  }
  qb.getRawMany = jest.fn(() => Promise.resolve(result.rows ?? []));
  qb.getOne = jest.fn(() => Promise.resolve(result.one ?? null));
  qb.getMany = jest.fn(() =>
    Promise.resolve(result.many ?? (result.one ? [result.one] : [])),
  );
  return qb;
};

describe('CategoryService', () => {
  let service: CategoryService;
  const userId = 'user-1';

  const mockCategoryRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const mockTransactionRepository = { createQueryBuilder: jest.fn() };
  const mockUserRepository = { findOneBy: jest.fn() };
  const mockManager = {
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    softRemove: jest.fn(),
  };
  const mockDataSource = {
    manager: mockManager,
    transaction: jest.fn(
      (work: (manager: typeof mockManager) => Promise<unknown>) =>
        work(mockManager),
    ),
  };
  const realExchangeRateService = new ExchangeRateService({} as never);
  const mockExchangeRateService = {
    getRates: jest.fn(),
    // These tests use one set of rates for every day
    ratesForDays: jest.fn(async () => {
      const rates = (await mockExchangeRateService.getRates()) as unknown;
      return () => rates;
    }),
    convert: jest.fn((...args: Parameters<ExchangeRateService['convert']>) =>
      realExchangeRateService.convert(...args),
    ),
  };

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoryService,
        {
          provide: getRepositoryToken(TransactionCategory),
          useValue: mockCategoryRepository,
        },
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockTransactionRepository,
        },
        { provide: getRepositoryToken(User), useValue: mockUserRepository },
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: ExchangeRateService, useValue: mockExchangeRateService },
      ],
    }).compile();

    service = module.get(CategoryService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockManager.create.mockImplementation(
      (_entity: unknown, fields: object) => fields,
    );
    mockManager.save.mockImplementation((entity: object | object[]) =>
      Promise.resolve(
        Array.isArray(entity) ? entity : { id: 'saved-id', ...entity },
      ),
    );
    mockCategoryRepository.create.mockImplementation(
      (fields: object) => fields,
    );
    mockCategoryRepository.save.mockImplementation((entity: object) =>
      Promise.resolve({ id: 'new-id', ...entity }),
    );
  });

  describe('seedDefaults', () => {
    it('should create every starter category for the user', async () => {
      await service.seedDefaults(userId);

      const topLevel = DEFAULT_CATEGORIES.length;
      const children = DEFAULT_CATEGORIES.reduce(
        (count, category) => count + (category.children?.length ?? 0),
        0,
      );
      const created = mockManager.create.mock.calls.map(
        ([, fields]) => fields as Record<string, unknown>,
      );
      expect(created).toHaveLength(topLevel + children);
      expect(
        created.every((c) => (c.user as { id: string }).id === userId),
      ).toBe(true);
      // Children take their parent's color and kind
      const groceries = created.find((c) => c.name === 'Groceries')!;
      expect(groceries).toEqual(
        expect.objectContaining({
          color: '#ef4444',
          kind: CategoryKind.EXPENSE,
          parentCategory: { id: 'saved-id' },
        }),
      );
    });
  });

  describe('findTree', () => {
    it('should nest subcategories under their parents', async () => {
      mockCategoryRepository.find.mockResolvedValue([
        {
          id: 'food',
          name: 'Food',
          icon: '🍽️',
          color: '#f00',
          kind: 'expense',
          parentCategory: null,
        },
        {
          id: 'groceries',
          name: 'Groceries',
          icon: '🛒',
          color: '#f00',
          kind: 'expense',
          parentCategory: { id: 'food' },
        },
        {
          id: 'salary',
          name: 'Salary',
          icon: '💼',
          color: '#0f0',
          kind: 'income',
          parentCategory: null,
        },
      ]);

      const tree = await service.findTree(userId);

      expect(tree.map((node) => node.id)).toEqual(['food', 'salary']);
      expect(tree[0].children.map((child) => child.id)).toEqual(['groceries']);
      expect(mockCategoryRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { user: { id: userId } } }),
      );
    });
  });

  describe('create', () => {
    it('should create a top-level category', async () => {
      const created = await service.create(userId, {
        name: '  Books ',
        icon: '📚',
        kind: CategoryKind.EXPENSE,
      });

      expect(created).toEqual(
        expect.objectContaining({ name: 'Books', parentId: null }),
      );
    });

    it("should give a subcategory its parent's kind and default color", async () => {
      mockCategoryRepository.findOne.mockResolvedValue({
        id: 'salary',
        icon: '💼',
        color: '#16a34a',
        kind: CategoryKind.INCOME,
        parentCategory: null,
      });

      await service.create(userId, {
        name: 'Bonus',
        kind: CategoryKind.EXPENSE,
        parentId: 'salary',
      });

      expect(mockCategoryRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: CategoryKind.INCOME,
          color: '#16a34a',
          parentCategory: { id: 'salary' },
        }),
      );
    });

    it('should not allow a third level', async () => {
      mockCategoryRepository.findOne.mockResolvedValue({
        id: 'groceries',
        parentCategory: { id: 'food' },
      });

      await expect(
        service.create(userId, { name: 'Fruit', parentId: 'groceries' }),
      ).rejects.toThrow(BadRequestException);
    });

    it("should not attach to another user's category", async () => {
      mockCategoryRepository.findOne.mockResolvedValue(null);

      await expect(
        service.create(userId, { name: 'x', parentId: 'not-mine' }),
      ).rejects.toThrow(BadRequestException);
      expect(mockCategoryRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'not-mine', user: { id: userId } },
        }),
      );
    });
  });

  describe('update', () => {
    const food = () => ({
      id: 'food',
      name: 'Food',
      icon: '🍽️',
      color: '#f00',
      kind: CategoryKind.EXPENSE,
      parentCategory: null,
      childCategories: [{ id: 'groceries' }],
    });

    it('should throw not found for categories the user does not own', async () => {
      mockCategoryRepository.findOne.mockResolvedValue(null);

      await expect(service.update(userId, 'x', { name: 'y' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should pass a kind change on to subcategories', async () => {
      mockCategoryRepository.findOne.mockResolvedValue(food());

      await service.update(userId, 'food', { kind: CategoryKind.INCOME });

      expect(mockManager.update).toHaveBeenCalledWith(
        TransactionCategory,
        expect.anything(),
        { kind: CategoryKind.INCOME },
      );
    });

    it('should not let a category with subcategories become a subcategory', async () => {
      mockCategoryRepository.findOne.mockResolvedValue(food());

      await expect(
        service.update(userId, 'food', { parentId: 'housing' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should not let a category become its own parent', async () => {
      mockCategoryRepository.findOne.mockResolvedValue({
        ...food(),
        childCategories: [],
      });

      await expect(
        service.update(userId, 'food', { parentId: 'food' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    beforeEach(() => {
      mockCategoryRepository.findOne.mockResolvedValue({
        id: 'food',
        childCategories: [{ id: 'groceries' }],
      });
    });

    it('should move transactions of the category and its subcategories to the replacement', async () => {
      mockCategoryRepository.findOneBy.mockResolvedValue({ id: 'other' });

      await expect(service.remove(userId, 'food', 'other')).resolves.toEqual({
        deletedIds: ['food', 'groceries'],
      });

      expect(mockManager.update).toHaveBeenCalledWith(
        Transaction,
        expect.anything(),
        { category: { id: 'other' } },
      );
      expect(mockManager.softRemove).toHaveBeenCalledWith([
        { id: 'groceries' },
        { id: 'food', childCategories: [{ id: 'groceries' }] },
      ]);
    });

    it('should leave transactions uncategorized without a replacement', async () => {
      await service.remove(userId, 'food');

      expect(mockManager.update).toHaveBeenCalledWith(
        Transaction,
        expect.anything(),
        { category: null },
      );
    });

    it('should reject a replacement that is being deleted too', async () => {
      await expect(service.remove(userId, 'food', 'groceries')).rejects.toThrow(
        BadRequestException,
      );
      expect(mockManager.softRemove).not.toHaveBeenCalled();
    });
  });

  describe('categoriesByVendor', () => {
    it('should give each merchant its category, or null when its recent ones differ', async () => {
      mockTransactionRepository.createQueryBuilder.mockReturnValue(
        queryBuilder({
          rows: [
            { vendor: 'Uber Eats', categoryId: 'restaurants' },
            { vendor: ' LIDL ', categoryId: 'groceries' },
            { vendor: 'uber eats', categoryId: 'groceries' },
            { vendor: 'Lidl', categoryId: 'groceries' },
          ],
        }),
      );

      const byVendor = await service.categoriesByVendor(userId);

      expect(byVendor.get('lidl')).toBe('groceries');
      expect(byVendor.get('uber eats')).toBeNull();
    });
  });

  describe('suggestForVendor', () => {
    it('should return the category last used for the vendor', async () => {
      const qb = queryBuilder({
        one: {
          category: {
            id: 'groceries',
            name: 'Groceries',
            icon: '🛒',
            color: '#f00',
            kind: 'expense',
            parentCategory: { id: 'food' },
          },
        },
      });
      mockTransactionRepository.createQueryBuilder.mockReturnValue(qb);

      await expect(
        service.suggestForVendor(userId, '  LIDL '),
      ).resolves.toEqual(
        expect.objectContaining({ id: 'groceries', parentId: 'food' }),
      );
      expect(qb.andWhere).toHaveBeenCalledWith(expect.any(String), {
        vendor: 'lidl',
      });
    });

    it('should guess nothing for a vendor filed under several categories lately', async () => {
      const row = (id: string) => ({
        category: { id, name: id, icon: '', color: '', kind: 'expense' },
      });
      mockTransactionRepository.createQueryBuilder.mockReturnValue(
        queryBuilder({ many: [row('restaurants'), row('groceries')] }),
      );

      await expect(
        service.suggestForVendor(userId, 'Uber Eats'),
      ).resolves.toBeNull();
    });

    it('should return null for a blank vendor without querying', async () => {
      await expect(service.suggestForVendor(userId, '  ')).resolves.toBeNull();
      expect(
        mockTransactionRepository.createQueryBuilder,
      ).not.toHaveBeenCalled();
    });
  });

  describe('spendingByCategory', () => {
    const categories = [
      {
        id: 'food',
        name: 'Food',
        icon: '🍽️',
        color: '#f00',
        kind: CategoryKind.EXPENSE,
        parentCategory: null,
      },
      {
        id: 'groceries',
        name: 'Groceries',
        icon: '🛒',
        color: '#f00',
        kind: CategoryKind.EXPENSE,
        parentCategory: { id: 'food', name: 'Food', icon: '🍽️', color: '#f00' },
      },
      {
        id: 'restaurants',
        name: 'Restaurants',
        icon: '🍴',
        color: '#f00',
        kind: CategoryKind.EXPENSE,
        parentCategory: { id: 'food', name: 'Food', icon: '🍽️', color: '#f00' },
      },
      {
        id: 'salary',
        name: 'Salary',
        icon: '💼',
        color: '#0f0',
        kind: CategoryKind.INCOME,
        parentCategory: null,
      },
    ];
    const row = (
      categoryId: string | null,
      currency: string,
      negative: number,
      positive: number,
      negativeCount: number,
      positiveCount: number,
    ) => ({
      categoryId,
      currency,
      negative: String(negative),
      positive: String(positive),
      negativeCount: String(negativeCount),
      positiveCount: String(positiveCount),
    });

    beforeEach(() => {
      mockUserRepository.findOneBy.mockResolvedValue({
        id: userId,
        baseCurrency: 'EUR',
      });
      mockExchangeRateService.getRates.mockResolvedValue({
        date: '2024-01-01',
        rates: { EUR: 1, HUF: 400 },
      });
      mockCategoryRepository.find.mockResolvedValue(categories);
    });

    it('should roll subcategories up into their parent, in the base currency', async () => {
      mockTransactionRepository.createQueryBuilder.mockReturnValue(
        queryBuilder({
          rows: [
            row('groceries', 'EUR', -80, 0, 4, 0),
            row('groceries', 'HUF', -8000, 0, 1, 0), // 20 EUR
            row('restaurants', 'EUR', -50, 0, 2, 0),
            row('salary', 'EUR', 0, 3000, 0, 1),
          ],
        }),
      );

      const result = await service.spendingByCategory(userId, 'a', 'b');

      expect(result.totalExpenses).toBe(150);
      expect(result.totalIncome).toBe(3000);
      expect(result.expenses).toHaveLength(1);
      expect(result.expenses[0]).toEqual(
        expect.objectContaining({
          categoryId: 'food',
          name: 'Food',
          total: 150,
          transactionCount: 7,
        }),
      );
      expect(result.expenses[0].children).toEqual([
        expect.objectContaining({ categoryId: 'groceries', total: 100 }),
        expect.objectContaining({ categoryId: 'restaurants', total: 50 }),
      ]);
      expect(result.income[0]).toEqual(
        expect.objectContaining({ categoryId: 'salary', total: 3000 }),
      );
    });

    it('should net refunds against spending in the same category', async () => {
      mockTransactionRepository.createQueryBuilder.mockReturnValue(
        queryBuilder({ rows: [row('restaurants', 'EUR', -50, 15, 2, 1)] }),
      );

      const result = await service.spendingByCategory(userId, 'a', 'b');

      expect(result.expenses[0].total).toBe(35);
      expect(result.income).toEqual([]);
    });

    it('should split uncategorized transactions by sign', async () => {
      mockTransactionRepository.createQueryBuilder.mockReturnValue(
        queryBuilder({ rows: [row(null, 'EUR', -30, 100, 3, 1)] }),
      );

      const result = await service.spendingByCategory(userId, 'a', 'b');

      expect(result.expenses).toEqual([
        expect.objectContaining({
          categoryId: null,
          name: 'Uncategorized',
          total: 30,
          transactionCount: 3,
        }),
      ]);
      expect(result.income).toEqual([
        expect.objectContaining({
          categoryId: null,
          total: 100,
          transactionCount: 1,
        }),
      ]);
    });

    it('should leave out and report currencies that cannot be converted', async () => {
      mockTransactionRepository.createQueryBuilder.mockReturnValue(
        queryBuilder({
          rows: [
            row('groceries', 'EUR', -10, 0, 1, 0),
            row('groceries', 'RSD', -1000, 0, 1, 0),
          ],
        }),
      );

      const result = await service.spendingByCategory(userId, 'a', 'b');

      expect(result.totalExpenses).toBe(10);
      expect(result.unconvertedCurrencies).toEqual(['RSD']);
    });
  });
});
