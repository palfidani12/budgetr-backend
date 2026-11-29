import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Budget } from 'src/database/typeorm-entities/budget.entity';
import { CategoryKind } from 'src/database/enums/category-kind.enum';
import { CategoryService } from 'src/modules/category/category.service';
import { roundMoney } from 'src/modules/transaction/pocket-balance';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';

export type BudgetStatus = 'ok' | 'warning' | 'over';

export type BudgetView = {
  id: string;
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  /** Monthly limit in the base currency. */
  amount: number;
  alertPercent: number;
};

export type BudgetProgress = BudgetView & {
  spent: number;
  /** Negative when over budget. */
  remaining: number;
  /** Can exceed 100. */
  percent: number;
  status: BudgetStatus;
};

const toView = (budget: Budget): BudgetView => ({
  id: budget.id,
  categoryId: budget.category.id,
  name: budget.category.name,
  icon: budget.category.icon,
  color: budget.category.color,
  amount: budget.amount,
  alertPercent: budget.alertPercent,
});

@Injectable()
export class BudgetService {
  constructor(
    @InjectRepository(Budget)
    private budgetRepository: Repository<Budget>,
    private categoryService: CategoryService,
  ) {}

  private async findOwnedEntity(userId: string, id: string) {
    const budget = await this.budgetRepository.findOne({
      where: { id, user: { id: userId } },
      relations: ['category'],
    });
    if (!budget) {
      throw new NotFoundException('Budget not found');
    }
    return budget;
  }

  async findAll(userId: string) {
    const budgets = await this.budgetRepository.find({
      where: { user: { id: userId } },
      relations: ['category'],
      order: { category: { name: 'ASC' } },
    });
    return budgets.map(toView);
  }

  async create(userId: string, dto: CreateBudgetDto) {
    const category = await this.categoryService.findAssignable(
      userId,
      dto.categoryId,
    );
    if (category.kind !== CategoryKind.EXPENSE) {
      throw new BadRequestException(
        'Budgets can only be set on spending categories',
      );
    }
    const existing = await this.budgetRepository.findOneBy({
      user: { id: userId },
      category: { id: category.id },
    });
    if (existing) {
      throw new ConflictException('This category already has a budget');
    }

    const saved = await this.budgetRepository.save(
      this.budgetRepository.create({
        user: { id: userId },
        category,
        amount: dto.amount,
        alertPercent: dto.alertPercent ?? 80,
      }),
    );
    return toView(saved);
  }

  async update(userId: string, id: string, dto: UpdateBudgetDto) {
    const budget = await this.findOwnedEntity(userId, id);
    if (dto.amount !== undefined) budget.amount = dto.amount;
    if (dto.alertPercent !== undefined) budget.alertPercent = dto.alertPercent;
    await this.budgetRepository.save(budget);
    return toView(budget);
  }

  async remove(userId: string, id: string) {
    const budget = await this.findOwnedEntity(userId, id);
    await this.budgetRepository.softRemove(budget);
    return { id };
  }

  /**
   * How each budget is doing over the given range (normally the current
   * month), from the same numbers as spending by category.
   */
  async status(userId: string, from: string, to: string) {
    const [budgets, spending] = await Promise.all([
      this.findAll(userId),
      this.categoryService.spendingByCategory(userId, from, to),
    ]);

    // Top-level totals already include their subcategories
    const spentById = new Map<string, number>();
    for (const group of spending.expenses) {
      if (group.categoryId) spentById.set(group.categoryId, group.total);
      for (const child of group.children) {
        if (child.categoryId && child.categoryId !== group.categoryId) {
          spentById.set(child.categoryId, child.total);
        }
      }
    }

    const progress: BudgetProgress[] = budgets.map((budget) => {
      const spent = Math.max(0, spentById.get(budget.categoryId) ?? 0);
      const percent = Math.round((spent / budget.amount) * 1000) / 10;
      return {
        ...budget,
        spent,
        remaining: roundMoney(budget.amount - spent),
        percent,
        status:
          spent > budget.amount
            ? 'over'
            : percent >= budget.alertPercent
              ? 'warning'
              : 'ok',
      };
    });

    return {
      baseCurrency: spending.baseCurrency,
      unconvertedCurrencies: spending.unconvertedCurrencies,
      budgets: progress,
    };
  }
}
