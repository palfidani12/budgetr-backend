/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import { UserService } from './user.service';
import { Repository } from 'typeorm';
import { User } from '../../database/typeorm-entities/user.entity';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { CategoryService } from 'src/modules/category/category.service';
import { CreateUserDto } from './dto/create-user.dto';
import {
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';

describe('UserService', () => {
  let userService: UserService;
  let repository: Repository<User>;
  let module: TestingModule;

  const createUserDto: CreateUserDto = {
    firstName: 'testuser',
    lastName: 'test',
    nickName: 'asdd',
    country: 'asdsad',
    email: 'test@example.com',
    password: 'password123',
  };

  const mockUserRepository = {
    create: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    find: jest.fn(),
    update: jest.fn(),
    save: jest.fn(),
    softRemove: jest.fn(),
  };

  const mockTransactionRepository = {};
  const mockManager = { create: jest.fn(), save: jest.fn() };
  const mockDataSource = {
    transaction: jest.fn(
      (work: (manager: typeof mockManager) => Promise<unknown>) =>
        work(mockManager),
    ),
  };
  const mockCategoryService = { seedDefaults: jest.fn() };

  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockTransactionRepository,
        },
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: CategoryService, useValue: mockCategoryService },
      ],
    }).compile();
  });

  beforeEach(() => {
    process.env.PASSWORD_HASHING_SECRET = 'mockSecret';

    userService = module.get<UserService>(UserService);
    repository = module.get<Repository<User>>(getRepositoryToken(User));
    jest.spyOn(argon2, 'hash').mockClear();
    Object.values(mockUserRepository).forEach((fn) => fn.mockReset());
    mockManager.create.mockReset();
    mockManager.save.mockReset();
    mockCategoryService.seedDefaults.mockReset();
  });

  it('should be defined', () => {
    expect(userService).toBeDefined();
  });

  describe('createUser', () => {
    it('should throw error if environment property is not set', async () => {
      delete process.env.PASSWORD_HASHING_SECRET;
      await expect(userService.createUser(createUserDto)).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should reject an email that is already registered', async () => {
      mockUserRepository.findOneBy.mockResolvedValue({ id: 'existing' });

      await expect(userService.createUser(createUserDto)).rejects.toThrow(
        ConflictException,
      );
      expect(argon2.hash).not.toHaveBeenCalled();
    });

    it('should throw error if password hashing fails', async () => {
      jest.spyOn(argon2, 'hash').mockRejectedValue(new Error());
      await expect(userService.createUser(createUserDto)).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should throw error if user save fails', async () => {
      jest.spyOn(argon2, 'hash').mockResolvedValue('hashedPassword');
      mockManager.save.mockRejectedValue(new Error());
      await expect(userService.createUser(createUserDto)).rejects.toThrow(
        InternalServerErrorException,
      );
      expect(mockCategoryService.seedDefaults).not.toHaveBeenCalled();
    });

    it('should fail (and roll back the user) if seeding categories fails', async () => {
      jest.spyOn(argon2, 'hash').mockResolvedValue('hashedPassword');
      mockManager.create.mockImplementation((_entity, user: object) => user);
      mockManager.save.mockImplementation((user: object) => ({
        ...user,
        id: 'savedUserId',
      }));
      mockCategoryService.seedDefaults.mockRejectedValue(new Error());

      await expect(userService.createUser(createUserDto)).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should create a user with starter categories', async () => {
      jest.spyOn(argon2, 'hash').mockResolvedValue('hashedPassword');
      mockManager.create.mockImplementation((_entity, user: object) => user);
      mockManager.save.mockImplementation((user: object) => ({
        ...user,
        id: 'savedUserId',
      }));
      const userDtoWithoutPassword = {
        firstName: 'testuser',
        lastName: 'test',
        nickName: 'asdd',
        country: 'asdsad',
        email: 'test@example.com',
      };

      expect(await userService.createUser(createUserDto)).toEqual({
        id: 'savedUserId',
        ...userDtoWithoutPassword,
      });

      expect(mockManager.create).toHaveBeenCalledWith(User, {
        ...createUserDto,
        password: 'hashedPassword',
      });
      expect(mockCategoryService.seedDefaults).toHaveBeenCalledWith(
        'savedUserId',
        mockManager,
      );
    });
  });

  describe('findUser', () => {
    it('should throw error if user retrieval throws error', async () => {
      mockUserRepository.findOne.mockRejectedValue(new Error());

      await expect(userService.findUser('user1')).rejects.toThrow(
        InternalServerErrorException,
      );
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'user1' },
        relations: ['moneyPockets'],
        order: { moneyPockets: { position: 'ASC', createdAt: 'ASC' } },
      });
    });

    it('should return the result of queryfn', async () => {
      mockUserRepository.findOne.mockResolvedValue({
        id: 'user1',
        nickName: 'sandor',
      });

      expect(await userService.findUser('user1')).toEqual({
        id: 'user1',
        nickName: 'sandor',
      });

      expect(mockUserRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'user1' },
        relations: ['moneyPockets'],
        order: { moneyPockets: { position: 'ASC', createdAt: 'ASC' } },
      });
    });

    it('should throw not found if the user does not exist', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(userService.findUser('user1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return the result of queryfn (byEmail)', async () => {
      mockUserRepository.findOneBy.mockResolvedValue({
        email: 'sandor@asd.com',
        nickName: 'sandor',
      });

      expect(await userService.findUserByEmail('sandor@asd.com')).toEqual({
        email: 'sandor@asd.com',
        nickName: 'sandor',
      });

      expect(mockUserRepository.findOneBy).toHaveBeenCalledWith({
        email: 'sandor@asd.com',
      });
    });
  });

  describe('updateUser', () => {
    it('should throw error if update is unsuccessful', async () => {
      mockUserRepository.update.mockRejectedValue(new Error());

      await expect(
        userService.updateUser('user1', {
          lastName: 'Janos',
        }),
      ).rejects.toThrow(InternalServerErrorException);

      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user1' },
        { lastName: 'Janos' },
      );
    });

    it('should return the updated user if update is successful', async () => {
      mockUserRepository.update.mockResolvedValue({ raw: 'SQL Result' });
      mockUserRepository.findOne.mockResolvedValue({
        id: 'user1',
        lastName: 'Janos',
      });

      await expect(
        userService.updateUser('user1', { lastName: 'Janos' }),
      ).resolves.toEqual({ id: 'user1', lastName: 'Janos' });

      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user1' },
        { lastName: 'Janos' },
      );
    });

    it('should reject an email that another user already has', async () => {
      mockUserRepository.findOneBy.mockResolvedValue({ id: 'someone-else' });

      await expect(
        userService.updateUser('user1', { email: 'taken@example.com' }),
      ).rejects.toThrow(ConflictException);
      expect(repository.update).not.toHaveBeenCalled();
    });
  });

  describe('removeUser', () => {
    it('should throw error if there is an error during the queryfn', async () => {
      mockUserRepository.findOneBy.mockRejectedValue(new Error());

      await expect(userService.removeUser('user1')).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should throw not found error if user is not found', async () => {
      mockUserRepository.findOneBy.mockResolvedValue(null);

      await expect(userService.removeUser('user1')).rejects.toThrow(
        NotFoundException,
      );

      expect(mockUserRepository.findOneBy).toHaveBeenCalledWith({
        id: 'user1',
      });

      expect(mockUserRepository.softRemove).not.toHaveBeenCalled();
    });

    it('should throw error if there is an error during the deletion', async () => {
      mockUserRepository.findOneBy.mockResolvedValue({
        id: 'user1',
        firstName: 'Jani',
      });

      mockUserRepository.softRemove.mockRejectedValue(new Error());

      await expect(userService.removeUser('user1')).rejects.toThrow(
        InternalServerErrorException,
      );

      expect(mockUserRepository.findOneBy).toHaveBeenCalledWith({
        id: 'user1',
      });
      expect(mockUserRepository.softRemove).toHaveBeenCalledWith({
        id: 'user1',
        firstName: 'Jani',
      });
    });

    it('should return user object when a deletion is successful', async () => {
      mockUserRepository.findOneBy.mockResolvedValue({
        id: 'user1',
        firstName: 'Jani',
      });
      mockUserRepository.softRemove.mockResolvedValue({
        id: 'user1',
        firstName: 'Jani',
        deletedAt: 'today',
      });

      await expect(userService.removeUser('user1')).resolves.toEqual({
        id: 'user1',
        firstName: 'Jani',
        deletedAt: 'today',
      });

      expect(mockUserRepository.findOneBy).toHaveBeenCalledWith({
        id: 'user1',
      });

      expect(mockUserRepository.softRemove).toHaveBeenCalledWith({
        id: 'user1',
        firstName: 'Jani',
      });
    });
  });
});
