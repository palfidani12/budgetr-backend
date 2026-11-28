import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Delete,
  Query,
} from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { SummaryQueryDto } from './dto/summary-query.dto';
import { Public } from 'src/modules/auth/public.decorator';
import {
  AuthenticatedUser,
  CurrentUser,
} from 'src/modules/auth/current-user.decorator';

/**
 * Every route except register acts on the logged-in user. There is
 * deliberately no way to read or change another user's account.
 */
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('summary')
  async getUserSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SummaryQueryDto,
  ) {
    return await this.userService.getUserSummary(
      user.userId,
      query.from,
      query.to,
    );
  }

  @Get('userTransactions')
  async getUserTransactions(@CurrentUser() user: AuthenticatedUser) {
    return await this.userService.getUserTransactions(user.userId);
  }

  // TODO: maybe move to auth controller
  @Public()
  @Post('register')
  async create(@Body() createUserDto: CreateUserDto) {
    const user = await this.userService.createUser(createUserDto);
    return { message: 'User created successfully', user };
  }

  @Get('me')
  async findMe(@CurrentUser() user: AuthenticatedUser) {
    return await this.userService.findUser(user.userId);
  }

  @Patch('me')
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return await this.userService.updateUser(user.userId, updateUserDto);
  }

  @Delete('me')
  async removeMe(@CurrentUser() user: AuthenticatedUser) {
    return await this.userService.removeUser(user.userId);
  }
}
