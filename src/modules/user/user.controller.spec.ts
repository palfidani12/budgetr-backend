import { Test, TestingModule } from '@nestjs/testing';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';

describe('UserController', () => {
  let userController: UserController;
  const mockUserService = {
    createUser: jest.fn(),
    findUser: jest.fn(),
    updateUser: jest.fn(),
    removeUser: jest.fn(),
    getUserSummary: jest.fn(),
    getUserTransactions: jest.fn(),
  };
  const currentUser = { userId: 'user-id', email: 'jani@gmail.com' };

  const mockUserDto = {
    firstName: 'Janos',
    lastName: 'Endrer',
    email: 'jani@gmail.com',
    password: 'hehe',
    country: 'Italy',
  } as CreateUserDto;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserController],
      providers: [{ provide: UserService, useValue: mockUserService }],
    }).compile();

    userController = module.get<UserController>(UserController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(userController).toBeDefined();
  });

  describe('create', () => {
    it('should call createUser function of userService with right dto and return result', async () => {
      mockUserService.createUser.mockResolvedValue({
        id: 'user-id',
        firstName: 'Janos',
      });

      expect(await userController.create(mockUserDto)).toEqual({
        message: 'User created successfully',
        user: {
          id: 'user-id',
          firstName: 'Janos',
        },
      });

      expect(mockUserService.createUser).toHaveBeenCalledWith(mockUserDto);
    });
  });

  describe('me', () => {
    it('should return the logged-in user', async () => {
      mockUserService.findUser.mockResolvedValue({ id: 'user-id' });

      expect(await userController.findMe(currentUser)).toEqual({
        id: 'user-id',
      });
      expect(mockUserService.findUser).toHaveBeenCalledWith('user-id');
    });

    it('should update the logged-in user', async () => {
      mockUserService.updateUser.mockResolvedValue({ id: 'user-id' });

      await userController.updateMe(currentUser, { firstName: 'Jancsi' });
      expect(mockUserService.updateUser).toHaveBeenCalledWith('user-id', {
        firstName: 'Jancsi',
      });
    });

    it('should delete the logged-in user', async () => {
      mockUserService.removeUser.mockResolvedValue({ id: 'user-id' });

      await userController.removeMe(currentUser);
      expect(mockUserService.removeUser).toHaveBeenCalledWith('user-id');
    });
  });

  describe('summary', () => {
    it('should pass the user id and query range to the service', async () => {
      mockUserService.getUserSummary.mockResolvedValue([]);

      await userController.getUserSummary(currentUser, {
        from: '2024-01-01T00:00:00Z',
        to: '2024-01-31T23:59:59Z',
      });
      expect(mockUserService.getUserSummary).toHaveBeenCalledWith(
        'user-id',
        '2024-01-01T00:00:00Z',
        '2024-01-31T23:59:59Z',
      );
    });
  });

  describe('userTransactions', () => {
    it("should return the logged-in user's transactions", async () => {
      mockUserService.getUserTransactions.mockResolvedValue([{ id: 't1' }]);

      expect(await userController.getUserTransactions(currentUser)).toEqual([
        { id: 't1' },
      ]);
      expect(mockUserService.getUserTransactions).toHaveBeenCalledWith(
        'user-id',
      );
    });
  });
});
