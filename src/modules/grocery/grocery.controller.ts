import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from 'src/modules/auth/current-user.decorator';
import { CreateGroupDto, UpdateGroupDto } from './dto/group.dto';
import { SaveItemsDto } from './dto/save-items.dto';
import { TripsQueryDto } from './dto/trips-query.dto';
import { GroceryService } from './grocery.service';

@Controller('grocery')
export class GroceryController {
  constructor(private groceryService: GroceryService) {}

  @Get('groups')
  async findGroups(@CurrentUser() user: AuthenticatedUser) {
    return await this.groceryService.findGroups(user.userId);
  }

  @Post('groups')
  async createGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateGroupDto,
  ) {
    return await this.groceryService.createGroup(user.userId, dto);
  }

  @Patch('groups/:id')
  async updateGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGroupDto,
  ) {
    return await this.groceryService.updateGroup(user.userId, id, dto);
  }

  @Delete('groups/:id')
  async removeGroup(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.groceryService.removeGroup(user.userId, id);
  }

  /** Shopping trips in a range (e.g. a month) with their items. */
  @Get('trips')
  async findTrips(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: TripsQueryDto,
  ) {
    return await this.groceryService.findTrips(
      user.userId,
      query.from,
      query.to,
    );
  }

  /** Replaces the items of one shopping trip. */
  @Put('trips/:transactionId/items')
  async saveItems(
    @CurrentUser() user: AuthenticatedUser,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() { items }: SaveItemsDto,
  ) {
    return await this.groceryService.saveItems(
      user.userId,
      transactionId,
      items,
    );
  }
}
