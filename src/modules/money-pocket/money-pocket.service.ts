import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { CreateMoneyPocketDto } from './dto/create-money-pocket.dto';
import { UpdateMoneyPocketDto } from './dto/update-money-pocket.dto';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { DataSource, Repository } from 'typeorm';
import { User } from 'src/database/typeorm-entities/user.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';

@Injectable()
export class MoneyPocketService {
  constructor(
    @InjectRepository(MoneyPocket)
    private moneyPocketRepository: Repository<MoneyPocket>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectDataSource()
    private dataSource: DataSource,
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
      const moneyPocket = this.moneyPocketRepository.create({
        balance: createMoneyPocketDto.startBalance,
        currency: createMoneyPocketDto.currency,
        name: createMoneyPocketDto.pocketName,
        type: createMoneyPocketDto.pocketType,
        iconUrl: createMoneyPocketDto.iconUrl,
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
        order: { createdAt: 'ASC' },
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while retrieving pockets',
      );
    }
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
    if (updateMoneyPocketDto.pocketName) {
      moneyPocket.name = updateMoneyPocketDto.pocketName;
    }
    if (updateMoneyPocketDto.pocketType) {
      moneyPocket.type = updateMoneyPocketDto.pocketType;
    }

    // Save only the pocket's own columns, not the relations loaded by findOne
    const pocketFields: Partial<MoneyPocket> = { ...moneyPocket };
    delete pocketFields.transactions;
    delete pocketFields.recurringTransactions;

    try {
      return await this.dataSource.transaction(async (manager) => {
        const updatedBalance = updateMoneyPocketDto.updatedBalance;
        if (
          updatedBalance !== undefined &&
          updatedBalance !== moneyPocket.balance
        ) {
          const adjustmentTransaction = manager.create(Transaction, {
            // Round to cents to avoid floating point noise like 0.30000000000000004
            amount:
              Math.round((updatedBalance - moneyPocket.balance) * 100) / 100,
            currency: moneyPocket.currency,
            name: 'User adjustment',
            vendorName: '',
            transactionTime: new Date().toISOString(),
            moneyPocket: { id: moneyPocket.id },
          });
          await manager.save(adjustmentTransaction);
          pocketFields.balance = updatedBalance;
        }

        return await manager.save(MoneyPocket, pocketFields);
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
