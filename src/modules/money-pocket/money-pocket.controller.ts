import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Put,
  ParseUUIDPipe,
} from '@nestjs/common';
import { MoneyPocketService } from './money-pocket.service';
import { CreateMoneyPocketDto } from './dto/create-money-pocket.dto';
import { UpdateMoneyPocketDto } from './dto/update-money-pocket.dto';
import { ReorderMoneyPocketsDto } from './dto/reorder-money-pockets.dto';
import {
  AuthenticatedUser,
  CurrentUser,
} from 'src/modules/auth/current-user.decorator';

@Controller('moneyPocket')
export class MoneyPocketController {
  constructor(private readonly moneyPocketService: MoneyPocketService) {}

  @Post()
  async createPocket(
    @CurrentUser() user: AuthenticatedUser,
    @Body() createMoneyPocketDto: CreateMoneyPocketDto,
  ) {
    return await this.moneyPocketService.create(
      user.userId,
      createMoneyPocketDto,
    );
  }

  @Get()
  async findAll(@CurrentUser() user: AuthenticatedUser) {
    return await this.moneyPocketService.findAll(user.userId);
  }

  // Declared before :id so "netWorth" isn't parsed as a pocket id
  @Get('netWorth')
  async getNetWorth(@CurrentUser() user: AuthenticatedUser) {
    return await this.moneyPocketService.getNetWorth(user.userId);
  }

  @Get(':id')
  async findOneById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return await this.moneyPocketService.findOne(user.userId, id);
  }

  // Declared before :id so "order" isn't parsed as a pocket id
  @Put('order')
  async reorderPockets(
    @CurrentUser() user: AuthenticatedUser,
    @Body() reorderMoneyPocketsDto: ReorderMoneyPocketsDto,
  ) {
    return await this.moneyPocketService.reorder(
      user.userId,
      reorderMoneyPocketsDto,
    );
  }

  @Put(':id')
  async updatePocketInformation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateMoneyPocketDto: UpdateMoneyPocketDto,
  ) {
    return await this.moneyPocketService.update(
      user.userId,
      id,
      updateMoneyPocketDto,
    );
  }

  @Delete(':id')
  async removePocket(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return await this.moneyPocketService.remove(user.userId, id);
  }
}
