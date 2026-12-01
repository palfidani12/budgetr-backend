import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { ImportRule } from 'src/database/typeorm-entities/import-rule.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { CategoryService } from 'src/modules/category/category.service';
import { CreateImportRuleDto } from './dto/create-import-rule.dto';

export type ImportRuleView = {
  id: string;
  pattern: string;
  action: ImportRule['action'];
  categoryId: string | null;
};

/** For ILIKE: the pattern's own % and _ are matched literally. */
const likeContains = (pattern: string) =>
  `%${pattern.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

@Injectable()
export class ImportRuleService {
  constructor(
    @InjectRepository(ImportRule)
    private ruleRepository: Repository<ImportRule>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectDataSource()
    private dataSource: DataSource,
    private categoryService: CategoryService,
  ) {}

  /** The user's rules, oldest first. Rules whose category was deleted are left out. */
  async findAll(userId: string): Promise<ImportRuleView[]> {
    const rules = await this.ruleRepository.find({
      where: { user: { id: userId } },
      relations: ['category'],
      order: { createdAt: 'ASC' },
    });
    return rules
      .filter((rule) => rule.action === 'transfer' || rule.category)
      .map((rule) => ({
        id: rule.id,
        pattern: rule.pattern,
        action: rule.action,
        categoryId: rule.category?.id ?? null,
      }));
  }

  async create(userId: string, dto: CreateImportRuleDto) {
    if (dto.action === 'category') {
      // Throws unless the category is the user's own
      await this.categoryService.resolveForTransaction(userId, dto.categoryId);
    }
    const rule = await this.ruleRepository.save(
      this.ruleRepository.create({
        user: { id: userId },
        pattern: dto.pattern.trim(),
        action: dto.action,
        category:
          dto.action === 'category' && dto.categoryId
            ? { id: dto.categoryId }
            : null,
      }),
    );
    return {
      id: rule.id,
      pattern: rule.pattern,
      action: rule.action,
      categoryId: dto.action === 'category' ? (dto.categoryId ?? null) : null,
    };
  }

  async remove(userId: string, id: string) {
    const rule = await this.findOwned(userId, id);
    await this.ruleRepository.softRemove(rule);
  }

  /**
   * Applies a rule to the user's regular transactions whose name or merchant
   * contains the pattern. Balances don't change.
   */
  async apply(userId: string, id: string) {
    const rule = await this.findOwned(userId, id);
    if (rule.action === 'category' && !rule.category) {
      throw new BadRequestException('The category of this rule was deleted');
    }
    const matches = await this.transactionRepository
      .createQueryBuilder('t')
      .innerJoin('t.moneyPocket', 'mp')
      .select('t.id', 'id')
      .where('mp.userId = :userId', { userId })
      .andWhere('t.kind = :kind', { kind: TransactionKind.REGULAR })
      .andWhere('(t.name ILIKE :like OR t.vendorName ILIKE :like)', {
        like: likeContains(rule.pattern),
      })
      .getRawMany<{ id: string }>();
    if (matches.length === 0) return { updated: 0 };

    await this.dataSource.transaction(async (manager) => {
      if (rule.action === 'category') {
        await manager
          .createQueryBuilder()
          .update(Transaction)
          .set({ category: { id: rule.category!.id } })
          .whereInIds(matches.map((m) => m.id))
          .execute();
        return;
      }
      // Each becomes its own lone transfer side; linking can pair it later
      for (const match of matches) {
        await manager.update(Transaction, match.id, {
          kind: TransactionKind.TRANSFER,
          transferId: randomUUID(),
          category: null,
        });
      }
    });
    return { updated: matches.length };
  }

  private async findOwned(userId: string, id: string) {
    const rule = await this.ruleRepository.findOne({
      where: { id, user: { id: userId } },
      relations: ['category'],
    });
    if (!rule) throw new NotFoundException('Rule not found');
    return rule;
  }
}
