import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from '../../database/typeorm-entities/user.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as argon2 from 'argon2';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';

export type UserSummaryRow = {
  income: number;
  spending: number;
  currency: string;
};

export type UserTransactionRow = {
  id: string;
  createdAt: string;
  amount: number;
  currency: string;
  name: string;
  vendorName: string;
  transactionTime: string;
  kind: TransactionKind;
  transferId: string | null;
  moneyPocketId: string;
  moneyPocketName: string;
};

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User) private userRepository: Repository<User>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
  ) {}

  async createUser(createUserDto: CreateUserDto): Promise<Partial<User>> {
    const hashingSecret = process.env.PASSWORD_HASHING_SECRET;
    let hashedPassword: string;

    if (!hashingSecret) {
      throw new InternalServerErrorException(
        'Environment variable is missing (PASSWORD_HASHING_SECRET)',
      );
    }

    const existingUser = await this.findUserByEmail(createUserDto.email);
    if (existingUser) {
      throw new ConflictException('A user with this email already exists');
    }

    try {
      hashedPassword = await argon2.hash(createUserDto.password, {
        secret: Buffer.from(hashingSecret),
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while hashing password',
      );
    }

    try {
      const user = this.userRepository.create({
        ...createUserDto,
        password: hashedPassword,
      });
      const savedUser: Partial<User> = await this.userRepository.save(user);
      delete savedUser.password;
      return savedUser;
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while creating user and saving',
      );
    }
  }

  async findUser(id: string) {
    let user: User | null;
    try {
      user = await this.userRepository.findOne({
        where: { id },
        relations: ['moneyPockets'],
        order: { moneyPockets: { createdAt: 'ASC' } },
      });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while getting the user',
      );
    }

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  /**
   * Includes the password hash (which is excluded from every other query), so
   * the result must only be used for authentication and never returned.
   */
  async findUserByEmailWithPassword(email: string) {
    try {
      return await this.userRepository
        .createQueryBuilder('user')
        .addSelect('user.password')
        .where('user.email = :email', { email })
        .getOne();
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while getting the user',
      );
    }
  }

  async findUserByEmail(email: string) {
    try {
      return await this.userRepository.findOneBy({ email });
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while getting the user',
      );
    }
  }

  async updateUser(id: string, updateUserDto: UpdateUserDto) {
    if (updateUserDto.email) {
      const userWithEmail = await this.findUserByEmail(updateUserDto.email);
      if (userWithEmail && userWithEmail.id !== id) {
        throw new ConflictException('A user with this email already exists');
      }
    }

    try {
      await this.userRepository.update({ id }, updateUserDto);
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while updating the user',
      );
    }

    return this.findUser(id);
  }

  async removeUser(id: string) {
    let userToRemove: User | null;
    try {
      userToRemove = await this.userRepository.findOneBy({ id });
    } catch (error) {
      throw new InternalServerErrorException(error, 'Failed to retrieve user');
    }

    if (!userToRemove) {
      throw new NotFoundException('User not found');
    }

    try {
      return await this.userRepository.softRemove(userToRemove);
    } catch (error) {
      throw new InternalServerErrorException(error, 'Failed to delete user');
    }
  }

  async getUserSummary(
    userId: string,
    from: string,
    to: string,
  ): Promise<UserSummaryRow[]> {
    try {
      const rows: { income: string; spending: string; currency: string }[] =
        await this.transactionRepository
          .createQueryBuilder('transaction')
          .innerJoin('transaction.moneyPocket', 'money_pocket')
          .select([
            'COALESCE(SUM(CASE WHEN transaction.amount > 0 THEN transaction.amount ELSE 0 END), 0) AS "income"',
            'COALESCE(SUM(CASE WHEN transaction.amount < 0 THEN transaction.amount ELSE 0 END), 0) AS "spending"',
            'transaction.currency AS "currency"',
          ])
          .where('money_pocket.userId = :userId', { userId })
          .andWhere('money_pocket.deletedAt IS NULL')
          // Transfers and balance corrections aren't income or spending
          .andWhere('transaction.kind = :kind', {
            kind: TransactionKind.REGULAR,
          })
          .andWhere('transaction.transactionTime BETWEEN :from AND :to', {
            from,
            to,
          })
          .groupBy('transaction.currency')
          .getRawMany();

      // SUM over numeric comes back as a string from Postgres
      return rows.map((row) => ({
        income: Number(row.income),
        spending: Number(row.spending),
        currency: row.currency,
      }));
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while calculating user summary',
      );
    }
  }

  async getUserTransactions(userId: string): Promise<UserTransactionRow[]> {
    try {
      const rows: (Omit<UserTransactionRow, 'amount'> & { amount: string })[] =
        await this.transactionRepository
          .createQueryBuilder('t')
          .innerJoin('t.moneyPocket', 'mp')
          .select([
            't.id AS "id"',
            't.createdAt AS "createdAt"',
            't.amount AS "amount"',
            't.currency AS "currency"',
            't.name AS "name"',
            't.vendorName AS "vendorName"',
            't.transactionTime AS "transactionTime"',
            't.kind AS "kind"',
            't.transferId AS "transferId"',
            'mp.id AS "moneyPocketId"',
            'mp.name AS "moneyPocketName"',
          ])
          .where('mp.userId = :userId', { userId })
          .andWhere('t.deletedAt IS NULL')
          .andWhere('mp.deletedAt IS NULL')
          .orderBy('t.transactionTime', 'DESC')
          .getRawMany();

      return rows.map((row) => ({ ...row, amount: Number(row.amount) }));
    } catch (error) {
      throw new InternalServerErrorException(
        error,
        'Error while getting user transactions',
      );
    }
  }
}
