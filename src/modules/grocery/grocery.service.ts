import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, In, Repository } from 'typeorm';
import { GroceryGroup } from 'src/database/typeorm-entities/grocery-group.entity';
import { TransactionItem } from 'src/database/typeorm-entities/transaction-item.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { ExchangeRateService } from 'src/modules/exchange-rate/exchange-rate.service';
import { roundMoney } from 'src/modules/transaction/pocket-balance';
import { DEFAULT_GROUPS } from './default-groups';
import { CreateGroupDto, UpdateGroupDto } from './dto/group.dto';
import { ItemDto } from './dto/save-items.dto';
import { ItemGrouperService } from './item-grouper.service';

export type GroupView = {
  id: string;
  name: string;
  icon: string;
  monthlyBudget: number | null;
};

export type ItemView = {
  id: string;
  description: string;
  quantity: number | null;
  amount: number;
  groupId: string | null;
};

export type TripView = {
  id: string;
  name: string;
  vendorName: string;
  /** Negative for spending, in the account's currency. */
  amount: number;
  currency: string;
  /** Multiply an amount in `currency` by this to get the base currency; null when no rate. */
  toBase: number | null;
  transactionTime: string;
  categoryId: string | null;
  moneyPocketName: string;
  receiptId: string | null;
  items: ItemView[];
};

const toGroupView = (group: GroceryGroup): GroupView => ({
  id: group.id,
  name: group.name,
  icon: group.icon,
  monthlyBudget: group.monthlyBudget ?? null,
});

/**
 * The Groceries tab: shopping trips (regular transactions in categories that
 * track items), the items on them, and the groups items are sorted into.
 */
@Injectable()
export class GroceryService {
  constructor(
    @InjectRepository(GroceryGroup)
    private groupRepository: Repository<GroceryGroup>,
    @InjectRepository(TransactionItem)
    private itemRepository: Repository<TransactionItem>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectDataSource()
    private dataSource: DataSource,
    private exchangeRateService: ExchangeRateService,
    private itemGrouper: ItemGrouperService,
  ) {}

  /** The user's groups by name. New users get the starter set the first time. */
  async findGroups(userId: string): Promise<GroupView[]> {
    let groups = await this.groupRepository.find({
      where: { user: { id: userId } },
      order: { name: 'ASC' },
    });
    if (groups.length === 0) {
      // Only seed once: a user who deleted every group keeps it that way
      const everHad = await this.groupRepository.count({
        where: { user: { id: userId } },
        withDeleted: true,
      });
      if (everHad === 0) {
        await this.groupRepository.save(
          DEFAULT_GROUPS.map((g) =>
            this.groupRepository.create({ ...g, user: { id: userId } }),
          ),
        );
        groups = await this.groupRepository.find({
          where: { user: { id: userId } },
          order: { name: 'ASC' },
        });
      }
    }
    return groups.map(toGroupView);
  }

  async createGroup(userId: string, dto: CreateGroupDto) {
    const group = await this.groupRepository.save(
      this.groupRepository.create({
        name: dto.name.trim(),
        icon: dto.icon ?? '🛒',
        monthlyBudget: dto.monthlyBudget ?? null,
        user: { id: userId },
      }),
    );
    return toGroupView(group);
  }

  async updateGroup(userId: string, id: string, dto: UpdateGroupDto) {
    const group = await this.findOwnedGroup(userId, id);
    if (dto.name !== undefined) group.name = dto.name.trim();
    if (dto.icon !== undefined) group.icon = dto.icon;
    if (dto.monthlyBudget !== undefined)
      group.monthlyBudget = dto.monthlyBudget;
    return toGroupView(await this.groupRepository.save(group));
  }

  /** Items in the group become ungrouped. */
  async removeGroup(userId: string, id: string) {
    const group = await this.findOwnedGroup(userId, id);
    await this.dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .update(TransactionItem)
        .set({ group: null })
        .where('"groupId" = :id', { id: group.id })
        .execute();
      await manager.softRemove(group);
    });
  }

  /** Shopping trips in the range, newest first, with their items. */
  async findTrips(userId: string, from: string, to: string) {
    const [user, transactions] = await Promise.all([
      this.userRepository.findOneBy({ id: userId }),
      this.transactionRepository.find({
        where: {
          kind: TransactionKind.REGULAR,
          transactionTime: Between(from, to),
          moneyPocket: { user: { id: userId } },
          category: { tracksItems: true },
        },
        relations: ['moneyPocket', 'category', 'receipt'],
        order: { transactionTime: 'DESC' },
      }),
    ]);
    if (!user) throw new NotFoundException('User not found');

    // Between includes the end; the range is meant to exclude it
    const trips = transactions.filter(
      (t) => new Date(t.transactionTime).getTime() < new Date(to).getTime(),
    );
    const items = trips.length
      ? await this.itemRepository.find({
          where: { transaction: { id: In(trips.map((t) => t.id)) } },
          relations: ['transaction', 'group'],
          order: { position: 'ASC' },
        })
      : [];

    const baseCurrency = user.baseCurrency;
    const dayOf = (t: Transaction) =>
      new Date(t.transactionTime).toISOString().slice(0, 10);
    // Each trip at the exchange rate of its own day
    const ratesOn = await this.exchangeRateService.ratesForDays(
      trips.filter((t) => t.currency !== baseCurrency).map(dayOf),
    );
    const toBase = (t: Transaction) => {
      if (t.currency === baseCurrency) return 1;
      const rates = ratesOn(dayOf(t));
      return rates
        ? this.exchangeRateService.convert(1, t.currency, baseCurrency, rates)
        : null;
    };

    return {
      baseCurrency,
      trips: trips.map(
        (t): TripView => ({
          id: t.id,
          name: t.name,
          vendorName: t.vendorName,
          amount: t.amount,
          currency: t.currency,
          toBase: toBase(t),
          transactionTime: t.transactionTime,
          categoryId: t.category?.id ?? null,
          moneyPocketName: t.moneyPocket.name,
          receiptId: t.receipt?.id ?? null,
          items: items
            .filter((item) => item.transaction.id === t.id)
            .map((item) => ({
              id: item.id,
              description: item.description,
              quantity: item.quantity,
              amount: item.amount,
              groupId: item.group?.id ?? null,
            })),
        }),
      ),
    };
  }

  /**
   * Replaces a trip's items. Items sent without a groupId get one picked: the
   * group used before for the same item, else the model's guess.
   */
  async saveItems(userId: string, transactionId: string, items: ItemDto[]) {
    const transaction = await this.transactionRepository.findOne({
      where: {
        id: transactionId,
        kind: TransactionKind.REGULAR,
        moneyPocket: { user: { id: userId } },
      },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');

    const groups = await this.groupRepository.find({
      where: { user: { id: userId } },
    });
    const owned = new Set(groups.map((g) => g.id));
    if (items.some((item) => item.groupId && !owned.has(item.groupId))) {
      throw new NotFoundException('Grocery group not found');
    }

    const toPick = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.groupId === undefined);
    const picked = await this.itemGrouper.suggest(
      userId,
      toPick.map(({ item }) => item.description),
      groups,
    );
    const groupIds = items.map((item) => item.groupId ?? null);
    toPick.forEach(({ index }, i) => {
      groupIds[index] = picked[i];
    });

    await this.dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .delete()
        .from(TransactionItem)
        .where('"transactionId" = :id', { id: transaction.id })
        .execute();
      if (items.length > 0) {
        await manager.save(
          items.map((item, index) =>
            manager.create(TransactionItem, {
              transaction: { id: transaction.id },
              description: item.description.trim(),
              quantity: item.quantity ?? null,
              amount: roundMoney(item.amount),
              group: groupIds[index] ? { id: groupIds[index] } : null,
              position: index,
            }),
          ),
        );
      }
    });
    return { saved: items.length };
  }

  private async findOwnedGroup(userId: string, id: string) {
    const group = await this.groupRepository.findOne({
      where: { id, user: { id: userId } },
    });
    if (!group) throw new NotFoundException('Grocery group not found');
    return group;
  }
}
