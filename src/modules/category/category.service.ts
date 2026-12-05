import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { TransactionCategory } from 'src/database/typeorm-entities/transaction-category.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { CategoryKind } from 'src/database/enums/category-kind.enum';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { ExchangeRateService } from 'src/modules/exchange-rate/exchange-rate.service';
import { roundMoney } from 'src/modules/transaction/pocket-balance';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { DEFAULT_CATEGORIES } from './default-categories';

export type CategoryView = {
  id: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
  /** Shows on the Groceries tab. */
  tracksItems: boolean;
  parentId: string | null;
};

export type CategoryTreeNode = CategoryView & { children: CategoryView[] };

export type SpendingGroup = {
  /** null for uncategorized transactions. */
  categoryId: string | null;
  name: string;
  icon: string;
  color: string;
  /** In the user's base currency; positive for both spending and income. */
  total: number;
  transactionCount: number;
  /**
   * What makes up the total: each subcategory with transactions, plus an
   * entry for the parent itself when transactions were filed directly on it.
   */
  children: Omit<SpendingGroup, 'children'>[];
};

export type SpendingByCategory = {
  baseCurrency: string;
  ratesDate: string | null;
  /** Currencies that couldn't be converted and are left out of the totals. */
  unconvertedCurrencies: string[];
  totalExpenses: number;
  totalIncome: number;
  /** Largest first. */
  expenses: SpendingGroup[];
  income: SpendingGroup[];
};

/**
 * A merchant whose last few transactions don't share one category (food and groceries both
 * from Uber Eats, say) varies: no category is guessed from its history.
 */
const MIXED_LOOKBACK = 5;

const UNCATEGORIZED = {
  categoryId: null,
  name: 'Uncategorized',
  icon: '❔',
  color: '#9ca3af',
};

const toView = (category: TransactionCategory): CategoryView => ({
  id: category.id,
  name: category.name,
  icon: category.icon,
  color: category.color,
  kind: category.kind,
  tracksItems: category.tracksItems,
  parentId: category.parentCategory?.id ?? null,
});

@Injectable()
export class CategoryService {
  constructor(
    @InjectRepository(TransactionCategory)
    private categoryRepository: Repository<TransactionCategory>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectDataSource()
    private dataSource: DataSource,
    private exchangeRateService: ExchangeRateService,
  ) {}

  /** Gives a new user the starter categories. */
  async seedDefaults(
    userId: string,
    manager: EntityManager = this.dataSource.manager,
  ) {
    for (const parent of DEFAULT_CATEGORIES) {
      const saved = await manager.save(
        manager.create(TransactionCategory, {
          name: parent.name,
          icon: parent.icon,
          color: parent.color,
          kind: parent.kind,
          user: { id: userId },
        }),
      );
      if (parent.children?.length) {
        await manager.save(
          parent.children.map((child) =>
            manager.create(TransactionCategory, {
              name: child.name,
              icon: child.icon,
              color: parent.color,
              kind: parent.kind,
              tracksItems: child.tracksItems ?? false,
              user: { id: userId },
              parentCategory: { id: saved.id },
            }),
          ),
        );
      }
    }
  }

  /** Top-level categories with their subcategories, expenses first, by name. */
  async findTree(userId: string): Promise<CategoryTreeNode[]> {
    let categories: TransactionCategory[];
    try {
      categories = await this.categoryRepository.find({
        where: { user: { id: userId } },
        relations: ['parentCategory'],
        order: { kind: 'ASC', name: 'ASC' },
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving categories',
      );
    }

    const views = categories.map(toView);
    return views
      .filter((category) => category.parentId === null)
      .map((parent) => ({
        ...parent,
        children: views.filter((child) => child.parentId === parent.id),
      }));
  }

  /** Throws NotFoundException unless the category belongs to userId. */
  async findOwned(userId: string, id: string) {
    let category: TransactionCategory | null;
    try {
      category = await this.categoryRepository.findOne({
        where: { id, user: { id: userId } },
        relations: ['parentCategory', 'childCategories'],
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving category',
      );
    }
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  /** A category the user can file a transaction under, or BadRequest. */
  async findAssignable(userId: string, id: string) {
    const category = await this.categoryRepository.findOneBy({
      id,
      user: { id: userId },
    });
    if (!category) {
      throw new BadRequestException('Category not found with given id');
    }
    return category;
  }

  private async findParent(userId: string, parentId: string) {
    const parent = await this.categoryRepository.findOne({
      where: { id: parentId, user: { id: userId } },
      relations: ['parentCategory'],
    });
    if (!parent) {
      throw new BadRequestException('Parent category not found');
    }
    if (parent.parentCategory) {
      throw new BadRequestException(
        'Subcategories cannot have their own subcategories',
      );
    }
    return parent;
  }

  async create(userId: string, dto: CreateCategoryDto): Promise<CategoryView> {
    const parent = dto.parentId
      ? await this.findParent(userId, dto.parentId)
      : null;

    try {
      const saved = await this.categoryRepository.save(
        this.categoryRepository.create({
          name: dto.name.trim(),
          icon: dto.icon ?? parent?.icon ?? '📦',
          color: dto.color ?? parent?.color ?? '#6b7280',
          tracksItems: dto.tracksItems ?? false,
          kind: parent?.kind ?? dto.kind ?? CategoryKind.EXPENSE,
          user: { id: userId },
          parentCategory: parent ? { id: parent.id } : null,
        }),
      );
      return toView(saved);
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while creating category',
      );
    }
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<CategoryView> {
    const category = await this.findOwned(userId, id);

    if (dto.parentId !== undefined) {
      if (dto.parentId === null) {
        category.parentCategory = null;
      } else {
        if (dto.parentId === id) {
          throw new BadRequestException('A category cannot be its own parent');
        }
        if (category.childCategories.length > 0) {
          throw new BadRequestException(
            'A category with subcategories cannot become a subcategory',
          );
        }
        const parent = await this.findParent(userId, dto.parentId);
        category.parentCategory = parent;
        category.kind = parent.kind;
      }
    }
    if (dto.name !== undefined) category.name = dto.name.trim();
    if (dto.icon !== undefined) category.icon = dto.icon;
    if (dto.color !== undefined) category.color = dto.color;
    if (dto.tracksItems !== undefined) category.tracksItems = dto.tracksItems;
    if (dto.kind !== undefined && !category.parentCategory) {
      category.kind = dto.kind;
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const { childCategories, ...fields } = category;
        const saved = await manager.save(TransactionCategory, fields);
        // Subcategories always share their parent's kind
        if (childCategories.length > 0) {
          await manager.update(
            TransactionCategory,
            { id: In(childCategories.map((child) => child.id)) },
            { kind: category.kind },
          );
        }
        return toView({ ...category, ...saved });
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while updating category',
      );
    }
  }

  /**
   * Deletes a category together with its subcategories. Their transactions
   * move to replacementId, or become uncategorized without one.
   */
  async remove(userId: string, id: string, replacementId?: string) {
    const category = await this.findOwned(userId, id);
    const removedIds = [id, ...category.childCategories.map((c) => c.id)];

    if (replacementId) {
      if (removedIds.includes(replacementId)) {
        throw new BadRequestException(
          'The replacement cannot be the category being deleted or one of its subcategories',
        );
      }
      await this.findAssignable(userId, replacementId);
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.update(
          Transaction,
          { category: { id: In(removedIds) } },
          { category: replacementId ? { id: replacementId } : null },
        );
        await manager.softRemove([...category.childCategories, category]);
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while deleting category',
      );
    }
    return { deletedIds: removedIds };
  }

  /**
   * The category last used for this vendor, so new transactions (and
   * scanned receipts) can be pre-filled. Matching ignores case and spacing.
   */
  async suggestForVendor(
    userId: string,
    vendorName: string,
  ): Promise<CategoryView | null> {
    const normalized = vendorName.trim().toLowerCase();
    if (!normalized) {
      return null;
    }
    const recent = await this.transactionRepository
      .createQueryBuilder('t')
      .innerJoin('t.moneyPocket', 'mp')
      .innerJoinAndSelect('t.category', 'c')
      .leftJoinAndSelect('c.parentCategory', 'parent')
      .where('mp.userId = :userId', { userId })
      .andWhere('LOWER(TRIM(t.vendorName)) = :vendor', { vendor: normalized })
      .andWhere('t.kind = :kind', { kind: TransactionKind.REGULAR })
      .orderBy('t.transactionTime', 'DESC')
      .take(MIXED_LOOKBACK)
      .getMany();

    // A merchant filed under several categories (Uber Eats: meals and groceries) gets no guess
    const ids = new Set(recent.map((t) => t.category?.id));
    return recent[0]?.category && ids.size === 1
      ? toView(recent[0].category)
      : null;
  }

  /**
   * The category used for each merchant (lowercased, trimmed), most recently
   * used merchants first; null when the merchant varies (see MIXED_LOOKBACK).
   */
  async categoriesByVendor(
    userId: string,
  ): Promise<Map<string, string | null>> {
    // shortcut: reads every categorized transaction; fine for one person's history
    const rows = await this.transactionRepository
      .createQueryBuilder('t')
      .innerJoin('t.moneyPocket', 'mp')
      .innerJoin('t.category', 'c')
      .select('t.vendorName', 'vendor')
      .addSelect('c.id', 'categoryId')
      .where('mp.userId = :userId', { userId })
      .andWhere('t.kind = :kind', { kind: TransactionKind.REGULAR })
      .orderBy('t.transactionTime', 'DESC')
      .getRawMany<{ vendor: string; categoryId: string }>();

    // The newest few categories per merchant, newest first
    const recent = new Map<string, string[]>();
    for (const row of rows) {
      const vendor = row.vendor.trim().toLowerCase();
      if (!vendor) continue;
      const seen = recent.get(vendor) ?? [];
      if (seen.length < MIXED_LOOKBACK)
        recent.set(vendor, [...seen, row.categoryId]);
    }
    const byVendor = new Map<string, string | null>();
    for (const [vendor, ids] of recent) {
      byVendor.set(vendor, new Set(ids).size === 1 ? ids[0] : null);
    }
    return byVendor;
  }

  /**
   * Regular (non-transfer) transactions in the range, grouped by top-level
   * category and converted to the user's base currency.
   *
   * Expense categories show net spending (refunds filed under the same
   * category reduce it); income categories show net income. Uncategorized
   * transactions are split by sign.
   */
  async spendingByCategory(
    userId: string,
    from: string,
    to: string,
  ): Promise<SpendingByCategory> {
    const [user, rows] = await Promise.all([
      this.userRepository.findOneBy({ id: userId }),
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('t.moneyPocket', 'mp')
        .leftJoin('t.category', 'c')
        .select('c.id', 'categoryId')
        .addSelect('t.currency', 'currency')
        .addSelect(
          `to_char(t.transactionTime AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
          'day',
        )
        .addSelect(
          'COALESCE(SUM(CASE WHEN t.amount < 0 THEN t.amount ELSE 0 END), 0)',
          'negative',
        )
        .addSelect(
          'COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0)',
          'positive',
        )
        .addSelect('COUNT(*) FILTER (WHERE t.amount < 0)', 'negativeCount')
        .addSelect('COUNT(*) FILTER (WHERE t.amount >= 0)', 'positiveCount')
        .where('mp.userId = :userId', { userId })
        .andWhere('mp.deletedAt IS NULL')
        .andWhere('t.kind = :kind', { kind: TransactionKind.REGULAR })
        .andWhere('t.transactionTime BETWEEN :from AND :to', { from, to })
        .groupBy('c.id')
        .addGroupBy('t.currency')
        .addGroupBy('day')
        .getRawMany<{
          categoryId: string | null;
          currency: string;
          day: string;
          negative: string;
          positive: string;
          negativeCount: string;
          positiveCount: string;
        }>(),
    ]);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const baseCurrency = user.baseCurrency;

    // Include soft-deleted categories so old transactions still get a name
    const categoryIds = [
      ...new Set(rows.map((row) => row.categoryId).filter(Boolean)),
    ] as string[];
    const categories = categoryIds.length
      ? await this.categoryRepository.find({
          where: { id: In(categoryIds) },
          relations: ['parentCategory'],
          withDeleted: true,
        })
      : [];
    const categoryById = new Map(categories.map((c) => [c.id, c]));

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

    type Leaf = Omit<SpendingGroup, 'children'>;
    const leaves = {
      [CategoryKind.EXPENSE]: new Map<string, Leaf>(),
      [CategoryKind.INCOME]: new Map<string, Leaf>(),
    };
    const add = (
      kind: CategoryKind,
      category: TransactionCategory | null,
      amount: number,
      count: number,
    ) => {
      const key = category?.id ?? 'uncategorized';
      const leaf = leaves[kind].get(key) ?? {
        ...(category
          ? {
              categoryId: category.id,
              name: category.name,
              icon: category.icon,
              color: category.color,
            }
          : UNCATEGORIZED),
        total: 0,
        transactionCount: 0,
      };
      leaf.total += amount;
      leaf.transactionCount += count;
      leaves[kind].set(key, leaf);
    };

    for (const row of rows) {
      const negative = convert(Number(row.negative), row.currency, row.day);
      const positive = convert(Number(row.positive), row.currency, row.day);
      const negativeCount = Number(row.negativeCount);
      const positiveCount = Number(row.positiveCount);
      const category = row.categoryId
        ? (categoryById.get(row.categoryId) ?? null)
        : null;

      if (!category) {
        if (negativeCount > 0) {
          add(CategoryKind.EXPENSE, null, -negative, negativeCount);
        }
        if (positiveCount > 0) {
          add(CategoryKind.INCOME, null, positive, positiveCount);
        }
      } else if (category.kind === CategoryKind.INCOME) {
        add(
          CategoryKind.INCOME,
          category,
          positive + negative,
          negativeCount + positiveCount,
        );
      } else {
        add(
          CategoryKind.EXPENSE,
          category,
          -(negative + positive),
          negativeCount + positiveCount,
        );
      }
    }

    const rollUp = (kind: CategoryKind): SpendingGroup[] => {
      const groups = new Map<string, SpendingGroup>();
      for (const leaf of leaves[kind].values()) {
        // Subcategories are grouped under their parent
        const parent = leaf.categoryId
          ? (categoryById.get(leaf.categoryId)?.parentCategory ?? null)
          : null;
        const head = parent
          ? {
              categoryId: parent.id,
              name: parent.name,
              icon: parent.icon,
              color: parent.color,
            }
          : {
              categoryId: leaf.categoryId,
              name: leaf.name,
              icon: leaf.icon,
              color: leaf.color,
            };
        const groupKey = head.categoryId ?? 'uncategorized';
        const group = groups.get(groupKey) ?? {
          ...head,
          total: 0,
          transactionCount: 0,
          children: [],
        };
        group.total += leaf.total;
        group.transactionCount += leaf.transactionCount;
        group.children.push({
          categoryId: leaf.categoryId,
          name: leaf.name,
          icon: leaf.icon,
          color: leaf.color,
          total: roundMoney(leaf.total),
          transactionCount: leaf.transactionCount,
        });
        groups.set(groupKey, group);
      }
      return [...groups.values()]
        .map((group) => ({
          ...group,
          total: roundMoney(group.total),
          children: group.children.sort((a, b) => b.total - a.total),
        }))
        .filter((group) => group.total !== 0 || group.transactionCount > 0)
        .sort((a, b) => b.total - a.total);
    };

    const expenses = rollUp(CategoryKind.EXPENSE);
    const income = rollUp(CategoryKind.INCOME);
    const sum = (groups: SpendingGroup[]) =>
      roundMoney(groups.reduce((total, group) => total + group.total, 0));

    return {
      baseCurrency,
      ratesDate: latestRates?.date ?? null,
      unconvertedCurrencies: [...unconverted],
      totalExpenses: sum(expenses),
      totalIncome: sum(income),
      expenses,
      income,
    };
  }

  /** Used by TransactionService to resolve ownership of a category to null-or-entity. */
  async resolveForTransaction(
    userId: string,
    categoryId: string | null | undefined,
  ) {
    if (categoryId === undefined) return undefined;
    if (categoryId === null) return null;
    return this.findAssignable(userId, categoryId);
  }
}
