import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { CreateMoneyPocketDto } from './dto/create-money-pocket.dto';
import { UpdateMoneyPocketDto } from './dto/update-money-pocket.dto';
import { ReorderMoneyPocketsDto } from './dto/reorder-money-pockets.dto';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { DataSource, Repository } from 'typeorm';
import { User } from 'src/database/typeorm-entities/user.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { PocketType } from 'src/database/enums/pocket-type.enum';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { ExchangeRateService } from 'src/modules/exchange-rate/exchange-rate.service';
import { roundMoney } from 'src/modules/transaction/pocket-balance';

export type NetWorth = {
  baseCurrency: string;
  /** Sum of every convertible pocket in baseCurrency (liabilities are negative). */
  total: number;
  /** Sum of the positive balances. */
  assets: number;
  /** Sum of the negative balances (a negative number). */
  liabilities: number;
  /** Publication date of the rates used, or null when none were available. */
  ratesDate: string | null;
  /** Currencies held that couldn't be converted and are missing from the totals. */
  unconvertedCurrencies: string[];
  /** Native (unconverted) totals per currency. */
  byCurrency: { currency: string; balance: number }[];
  /** Converted totals per pocket type. */
  byType: { type: PocketType; total: number }[];
  pockets: {
    id: string;
    name: string;
    type: PocketType;
    currency: string;
    balance: number;
    /** null when the pocket's currency couldn't be converted. */
    convertedBalance: number | null;
  }[];
};

type TypeSpecificFields = Pick<
  MoneyPocket,
  'creditLimit' | 'goalAmount' | 'goalDeadline' | 'loanAmount'
>;

/**
 * Keeps only the optional fields that make sense for the pocket's type, so
 * e.g. a savings goal doesn't linger after a pocket is changed to cash.
 */
const fieldsForType = (
  type: PocketType,
  fields: TypeSpecificFields,
): TypeSpecificFields => ({
  creditLimit:
    type === PocketType.CREDIT_CARD ? (fields.creditLimit ?? null) : null,
  goalAmount: type === PocketType.SAVINGS ? (fields.goalAmount ?? null) : null,
  goalDeadline:
    type === PocketType.SAVINGS ? (fields.goalDeadline ?? null) : null,
  loanAmount: type === PocketType.LOAN ? (fields.loanAmount ?? null) : null,
});

@Injectable()
export class MoneyPocketService {
  constructor(
    @InjectRepository(MoneyPocket)
    private moneyPocketRepository: Repository<MoneyPocket>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectDataSource()
    private dataSource: DataSource,
    private exchangeRateService: ExchangeRateService,
  ) {}

  async create(userId: string, createMoneyPocketDto: CreateMoneyPocketDto) {
    let user: User | null;
    try {
      user = await this.userRepository.findOneBy({ id: userId });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving the user',
      );
    }

    if (!user) {
      throw new NotFoundException('User with userId not found');
    }

    try {
      // New accounts go last
      const position = await this.moneyPocketRepository.count({
        where: { user: { id: userId } },
      });
      const moneyPocket = this.moneyPocketRepository.create({
        position,
        balance: createMoneyPocketDto.startBalance,
        currency: createMoneyPocketDto.currency,
        name: createMoneyPocketDto.pocketName,
        type: createMoneyPocketDto.pocketType,
        iconUrl: createMoneyPocketDto.iconUrl,
        groupName: createMoneyPocketDto.groupName?.trim() || null,
        ...fieldsForType(createMoneyPocketDto.pocketType, {
          creditLimit: createMoneyPocketDto.creditLimit ?? null,
          goalAmount: createMoneyPocketDto.goalAmount ?? null,
          goalDeadline: createMoneyPocketDto.goalDeadline ?? null,
          loanAmount: createMoneyPocketDto.loanAmount ?? null,
        }),
        user,
      });

      const savedMoneyPocket =
        await this.moneyPocketRepository.save(moneyPocket);

      // Don't echo the owning user back to the client
      const pocket: Partial<MoneyPocket> = { ...savedMoneyPocket };
      delete pocket.user;
      return pocket;
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while creating pocket',
      );
    }
  }

  async findAll(userId: string) {
    try {
      return await this.moneyPocketRepository.find({
        where: { user: { id: userId } },
        order: { position: 'ASC', createdAt: 'ASC' },
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving pockets',
      );
    }
  }

  /**
   * Saves a new order and grouping, as dragged on the Overview. Accounts left
   * out keep their place after the listed ones.
   */
  async reorder(userId: string, dto: ReorderMoneyPocketsDto) {
    const ids = dto.pockets.map((pocket) => pocket.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('An account is listed twice');
    }
    const owned = new Set(
      (await this.findAll(userId)).map((pocket) => pocket.id),
    );
    if (ids.some((id) => !owned.has(id))) {
      throw new NotFoundException('Money pocket not found');
    }
    await this.dataSource.transaction(async (manager) => {
      for (const [position, pocket] of dto.pockets.entries()) {
        await manager.update(
          MoneyPocket,
          { id: pocket.id },
          { position, groupName: pocket.groupName?.trim() || null },
        );
      }
    });
    return this.findAll(userId);
  }

  /** All pockets added up in the user's base currency. */
  async getNetWorth(userId: string): Promise<NetWorth> {
    const [user, pockets, rates] = await Promise.all([
      this.userRepository.findOneBy({ id: userId }),
      this.findAll(userId),
      this.exchangeRateService.getRates(),
    ]);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const baseCurrency = user.baseCurrency;

    const converted = pockets.map((pocket) => {
      const value =
        pocket.currency === baseCurrency
          ? pocket.balance
          : rates
            ? this.exchangeRateService.convert(
                pocket.balance,
                pocket.currency,
                baseCurrency,
                rates,
              )
            : null;
      return {
        id: pocket.id,
        name: pocket.name,
        type: pocket.type,
        currency: pocket.currency,
        balance: pocket.balance,
        convertedBalance: value === null ? null : roundMoney(value),
      };
    });

    const sum = (values: number[]) =>
      roundMoney(values.reduce((total, value) => total + value, 0));
    const convertible = converted
      .map((pocket) => pocket.convertedBalance)
      .filter((value): value is number => value !== null);

    const byCurrency = new Map<string, number>();
    const byType = new Map<PocketType, number>();
    for (const pocket of converted) {
      byCurrency.set(
        pocket.currency,
        (byCurrency.get(pocket.currency) ?? 0) + pocket.balance,
      );
      if (pocket.convertedBalance !== null) {
        byType.set(
          pocket.type,
          (byType.get(pocket.type) ?? 0) + pocket.convertedBalance,
        );
      }
    }

    return {
      baseCurrency,
      total: sum(convertible),
      assets: sum(convertible.filter((value) => value > 0)),
      liabilities: sum(convertible.filter((value) => value < 0)),
      ratesDate: rates?.date ?? null,
      unconvertedCurrencies: [
        ...new Set(
          converted
            .filter((pocket) => pocket.convertedBalance === null)
            .map((pocket) => pocket.currency),
        ),
      ],
      byCurrency: [...byCurrency].map(([currency, balance]) => ({
        currency,
        balance: roundMoney(balance),
      })),
      byType: [...byType].map(([type, total]) => ({
        type,
        total: roundMoney(total),
      })),
      pockets: converted,
    };
  }

  /** Throws NotFoundException unless the pocket exists and belongs to userId. */
  async findOne(userId: string, id: string) {
    let moneyPocket: MoneyPocket | null;
    try {
      moneyPocket = await this.moneyPocketRepository.findOne({
        where: { id, user: { id: userId } },
        relations: ['transactions', 'recurringTransactions'],
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving pocket',
      );
    }
    if (!moneyPocket) {
      throw new NotFoundException('Pocket not found');
    }

    return moneyPocket;
  }

  async update(
    userId: string,
    id: string,
    updateMoneyPocketDto: UpdateMoneyPocketDto,
  ) {
    const moneyPocket = await this.findOne(userId, id);
    if (updateMoneyPocketDto.iconUrl !== undefined) {
      moneyPocket.iconUrl = updateMoneyPocketDto.iconUrl;
    }
    if (updateMoneyPocketDto.groupName !== undefined) {
      moneyPocket.groupName = updateMoneyPocketDto.groupName?.trim() || null;
    }
    if (updateMoneyPocketDto.pocketName) {
      moneyPocket.name = updateMoneyPocketDto.pocketName;
    }
    if (updateMoneyPocketDto.pocketType) {
      moneyPocket.type = updateMoneyPocketDto.pocketType;
    }
    // undefined = leave as is, null = clear
    const pick = <K extends keyof TypeSpecificFields>(key: K) =>
      updateMoneyPocketDto[key] !== undefined
        ? (updateMoneyPocketDto[key] as TypeSpecificFields[K])
        : moneyPocket[key];
    Object.assign(
      moneyPocket,
      fieldsForType(moneyPocket.type, {
        creditLimit: pick('creditLimit'),
        goalAmount: pick('goalAmount'),
        goalDeadline: pick('goalDeadline'),
        loanAmount: pick('loanAmount'),
      }),
    );

    // Save only the pocket's own columns, not the relations loaded by findOne.
    // The balance is left out too: it only changes through increments, so a
    // stale value here can't overwrite a transaction saved in the meantime.
    const pocketFields: Partial<MoneyPocket> = { ...moneyPocket };
    delete pocketFields.transactions;
    delete pocketFields.recurringTransactions;
    delete pocketFields.balance;

    try {
      return await this.dataSource.transaction(async (manager) => {
        const updatedBalance = updateMoneyPocketDto.updatedBalance;
        if (
          updatedBalance !== undefined &&
          updatedBalance !== moneyPocket.balance
        ) {
          // Round to cents to avoid floating point noise like 0.30000000000000004
          const delta =
            Math.round((updatedBalance - moneyPocket.balance) * 100) / 100;
          const adjustmentTransaction = manager.create(Transaction, {
            amount: delta,
            currency: moneyPocket.currency,
            name: 'User adjustment',
            vendorName: '',
            kind: TransactionKind.ADJUSTMENT,
            transactionTime: new Date().toISOString(),
            moneyPocket: { id: moneyPocket.id },
          });
          await manager.save(adjustmentTransaction);
          await manager.increment(
            MoneyPocket,
            { id: moneyPocket.id },
            'balance',
            delta,
          );
        }

        await manager.save(MoneyPocket, pocketFields);
        return await manager.findOneByOrFail(MoneyPocket, {
          id: moneyPocket.id,
        });
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while saving updated pocket',
      );
    }
  }

  async remove(userId: string, id: string) {
    const pocketToRemove = await this.findOne(userId, id);

    try {
      return await this.moneyPocketRepository.softRemove(pocketToRemove);
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Failed to delete money pocket',
      );
    }
  }
}
