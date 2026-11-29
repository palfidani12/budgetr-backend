import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { JwtService } from '@nestjs/jwt';
import {
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { Response } from 'express';
import { UserService } from '../user/user.service';

describe('AuthService', () => {
  let authService: AuthService;
  const findUserByEmailMock = jest.fn();
  const jwtServiceSignMock = jest.fn();
  const jwtServiceVerifyAsyncMock = jest.fn();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UserService,
          useValue: {
            findUserByEmail: findUserByEmailMock,
            findUserByEmailWithPassword: findUserByEmailMock,
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jwtServiceSignMock,
            verifyAsync: jwtServiceVerifyAsyncMock,
          },
        },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
    process.env.PASSWORD_HASHING_SECRET = 'mockedSecret';
    findUserByEmailMock.mockClear();
    jest.spyOn(argon2, 'verify').mockClear();
  });

  it('should be defined', () => {
    expect(authService).toBeDefined();
  });

  describe('validateUser', () => {
    const mockValidateUserProps = {
      email: 'sandor@gmail.com',
      givenPassword: 'sandor',
    };

    it('should throw error if environment variable is undefined', async () => {
      delete process.env.PASSWORD_HASHING_SECRET;
      await expect(
        authService.validateUser(mockValidateUserProps),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('should throw error if there is an error while retrieving the user', async () => {
      findUserByEmailMock.mockRejectedValue(new Error());
      await expect(
        authService.validateUser(mockValidateUserProps),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('should call userService with correct email', async () => {
      jest.spyOn(argon2, 'verify').mockResolvedValue(false);
      findUserByEmailMock.mockResolvedValue({
        password: '$argon2id$v=19$mock',
      });
      await authService.validateUser(mockValidateUserProps);
      expect(findUserByEmailMock).toHaveBeenCalledTimes(1);
      expect(findUserByEmailMock).toHaveBeenCalledWith(
        mockValidateUserProps.email,
      );
    });

    it('should throw unauthorized error if there is no user matching the email', async () => {
      findUserByEmailMock.mockResolvedValue(null);
      await expect(
        authService.validateUser(mockValidateUserProps),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw 505 if there is an error during the validation of the token', async () => {
      jest.spyOn(argon2, 'verify').mockRejectedValue(Error);
      findUserByEmailMock.mockResolvedValue({
        password: '$argon2id$v=19$mock',
      });
      await expect(
        authService.validateUser(mockValidateUserProps),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('should return the user without the password hash, if the verification is correct', async () => {
      jest.spyOn(argon2, 'verify').mockResolvedValue(true);
      findUserByEmailMock.mockResolvedValue({
        password: '$argon2id$v=19$m=65536,t=3,p=4$mock',
        id: 'sandor',
      });

      expect(await authService.validateUser(mockValidateUserProps)).toEqual({
        id: 'sandor',
      });
    });

    it('should reject an account whose password was stored without hashing', async () => {
      const verify = jest.spyOn(argon2, 'verify');
      findUserByEmailMock.mockResolvedValue({
        id: 'u1',
        password: 'plain-text',
      });

      await expect(
        authService.validateUser(mockValidateUserProps),
      ).resolves.toBeNull();
      expect(verify).not.toHaveBeenCalled();
    });

    it('should return null if the verification is unsuccessful', async () => {
      const verifySpy = jest.spyOn(argon2, 'verify').mockResolvedValue(false);
      findUserByEmailMock.mockResolvedValue({
        password: '$argon2id$v=19$m=65536,t=3,p=4$mock',
        id: 'sandor',
      });

      expect(await authService.validateUser(mockValidateUserProps)).toEqual(
        null,
      );
      expect(verifySpy).toHaveBeenCalledWith(
        '$argon2id$v=19$m=65536,t=3,p=4$mock',
        mockValidateUserProps.givenPassword,
        {
          secret: Buffer.from('mockedSecret'),
        },
      );
    });
  });

  describe('login', () => {
    const mockResCookieFunction = jest.fn();
    const res = { cookie: mockResCookieFunction } as unknown as Response;
    it('should throw internal server error if any of the environment variables are missing', () => {
      expect(() =>
        authService.login({ email: 'sandor@gmail.com', id: 'user-2313' }, res),
      ).toThrow(InternalServerErrorException);
    });

    it('should sign token and refresh token with correct props and attach cookie to the request and return accesstoken and userid', () => {
      process.env.ACCESS_JWT_SECRET = 'mockJwtSecret';
      process.env.REFRESH_JWT_SECRET = 'mockRefreshJwtSecret';
      process.env.ACCESS_EXPIRES_IN = 'mockAccessExpiresIn';
      process.env.REFRESH_EXPIRES_IN = 'mockRefreshExpiresIn';

      jwtServiceSignMock
        .mockReturnValueOnce('token-1')
        .mockReturnValueOnce('token-2');

      expect(
        authService.login({ email: 'sandor@gmail.com', id: 'user-2313' }, res),
      ).toEqual({ accessToken: 'token-1', userId: 'user-2313' });

      expect(jwtServiceSignMock).toHaveBeenCalledTimes(2);
      expect(jwtServiceSignMock).toHaveBeenCalledWith(
        { email: 'sandor@gmail.com', sub: 'user-2313' },
        { secret: 'mockJwtSecret', expiresIn: 'mockAccessExpiresIn' },
      );
      expect(jwtServiceSignMock).toHaveBeenCalledWith(
        { email: 'sandor@gmail.com', sub: 'user-2313' },
        { secret: 'mockRefreshJwtSecret', expiresIn: 'mockRefreshExpiresIn' },
      );

      expect(mockResCookieFunction).toHaveBeenCalledTimes(1);
      expect(mockResCookieFunction).toHaveBeenCalledWith(
        'refreshToken',
        'token-2',
        {
          httpOnly: true,
          secure: true,
          sameSite: 'strict',
          path: '/auth/refresh',
          maxAge: 7 * 24 * 60 * 60 * 1000,
        },
      );
    });
  });

  describe('refresh tokens', () => {
    afterEach(() => {
      jest.clearAllMocks();
    });

    it('should throw an error if any of the environment variables are missing', async () => {
      delete process.env.ACCESS_JWT_SECRET;
      await expect(authService.refreshTokens('token')).rejects.toThrow(
        InternalServerErrorException,
      );
      process.env.ACCESS_JWT_SECRET = 'mockJwtSecret';
    });

    it('should throw an error if jwtservice verifyasync throws an error', async () => {
      jwtServiceVerifyAsyncMock.mockRejectedValue(InternalServerErrorException);
      await expect(authService.refreshTokens('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw an error if user retrieval throws an error', async () => {
      jwtServiceVerifyAsyncMock.mockResolvedValue({
        email: 'mockEmail',
        sub: 'mockSub',
      });
      findUserByEmailMock.mockRejectedValue(Error);
      await expect(authService.refreshTokens('token')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(findUserByEmailMock).toHaveBeenCalledTimes(1);
      expect(findUserByEmailMock).toHaveBeenCalledWith('mockEmail');
    });

    it('should throw an error if user does not exist', async () => {
      jwtServiceVerifyAsyncMock.mockResolvedValue({
        email: 'mockEmail',
        sub: 'mockSub',
      });
      findUserByEmailMock.mockResolvedValue(null);
      await expect(authService.refreshTokens('token')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(findUserByEmailMock).toHaveBeenCalledTimes(1);
      expect(findUserByEmailMock).toHaveBeenCalledWith('mockEmail');
    });

    it('should return refreshed token (happy path)', async () => {
      jwtServiceVerifyAsyncMock.mockResolvedValue({
        email: 'userEmail',
        sub: 'mockSub',
      });
      findUserByEmailMock.mockResolvedValue({
        id: 'userId',
        email: 'userEmail',
      });
      jwtServiceSignMock.mockReturnValue('newAccessToken');

      await expect(authService.refreshTokens('refreshToken')).resolves.toEqual({
        accessToken: 'newAccessToken',
        userId: 'userId',
      });

      expect(jwtServiceVerifyAsyncMock).toHaveBeenCalledTimes(1);
      expect(jwtServiceVerifyAsyncMock).toHaveBeenCalledWith('refreshToken', {
        secret: 'mockRefreshJwtSecret',
      });

      expect(findUserByEmailMock).toHaveBeenCalledTimes(1);
      expect(findUserByEmailMock).toHaveBeenCalledWith('userEmail');

      expect(jwtServiceSignMock).toHaveBeenCalledTimes(1);
      expect(jwtServiceSignMock).toHaveBeenCalledWith(
        { sub: 'userId', email: 'userEmail' },
        {
          secret: 'mockJwtSecret',
          expiresIn: 'mockAccessExpiresIn',
        },
      );
    });
  });

  describe('logout', () => {
    const mockClearCookieFunction = jest.fn();
    const res = { clearCookie: mockClearCookieFunction } as unknown as Response;
    it('should call the responses clearCookie function with the correct props', () => {
      authService.logout(res);
      expect(mockClearCookieFunction).toHaveBeenCalledTimes(1);
      expect(mockClearCookieFunction).toHaveBeenCalledWith('refreshToken', {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/auth/refresh',
      });
    });
  });
});
