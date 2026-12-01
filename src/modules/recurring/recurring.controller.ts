import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from 'src/modules/auth/current-user.decorator';
import { CreateRecurringDto } from './dto/create-recurring.dto';
import { UpcomingQueryDto } from './dto/upcoming-query.dto';
import { UpdateRecurringDto } from './dto/update-recurring.dto';
import { RecurringService } from './recurring.service';
import { RecurringSuggestionService } from './recurring-suggestion.service';

@Controller('recurring')
export class RecurringController {
  constructor(
    private recurringService: RecurringService,
    private suggestionService: RecurringSuggestionService,
  ) {}

  @Get()
  async findAll(@CurrentUser() user: AuthenticatedUser) {
    return await this.recurringService.findAll(user.userId);
  }

  // Declared before :id so "upcoming" isn't parsed as an id
  @Get('upcoming')
  async upcoming(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: UpcomingQueryDto,
  ) {
    return await this.recurringService.upcoming(user.userId, query.days);
  }

  /** Repeating payments in the history that have no schedule yet. */
  @Get('suggestions')
  async suggestions(@CurrentUser() user: AuthenticatedUser) {
    return await this.suggestionService.suggest(user.userId);
  }

  @Get(':id')
  async findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return await this.recurringService.findOne(user.userId, id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRecurringDto,
  ) {
    return await this.recurringService.create(user.userId, dto);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRecurringDto,
  ) {
    return await this.recurringService.update(user.userId, id, dto);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return await this.recurringService.remove(user.userId, id);
  }
}
