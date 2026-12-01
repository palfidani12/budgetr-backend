import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Patch,
  Delete,
  ParseUUIDPipe,
} from '@nestjs/common';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { CreateTransactionsDto } from './dto/create-transactions.dto';
import { SetCategoriesDto } from './dto/set-categories.dto';
import { TransactionService } from './transaction.service';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import {
  AuthenticatedUser,
  CurrentUser,
} from 'src/modules/auth/current-user.decorator';

@Controller('transaction')
export class TransactionController {
  constructor(private transactionService: TransactionService) {}

  @Post('create')
  async createTransaction(
    @CurrentUser() user: AuthenticatedUser,
    @Body() createTransactionDto: CreateTransactionDto,
  ) {
    return await this.transactionService.createTransaction(
      user.userId,
      createTransactionDto,
    );
  }

  /** Saves a receipt split across categories, or an imported statement, in one go. */
  @Post('bulk')
  async createTransactions(
    @CurrentUser() user: AuthenticatedUser,
    @Body() { transactions }: CreateTransactionsDto,
  ) {
    const saved = await this.transactionService.createTransactions(
      user.userId,
      transactions,
    );
    return { created: saved.length, ids: saved.map((t) => t.id) };
  }

  @Get()
  async getTransactions(@CurrentUser() user: AuthenticatedUser) {
    return await this.transactionService.getTransactions(user.userId);
  }

  @Get(':id')
  async getTransactionById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return await this.transactionService.getTransactionById(user.userId, id);
  }

  // Before :id, so "categories" isn't read as a transaction id
  @Patch('categories')
  async setCategories(
    @CurrentUser() user: AuthenticatedUser,
    @Body() { updates }: SetCategoriesDto,
  ) {
    return await this.transactionService.setCategories(user.userId, updates);
  }

  @Patch(':id')
  async updateTransaction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateTransactionDto: UpdateTransactionDto,
  ) {
    return await this.transactionService.updateTransaction(
      user.userId,
      id,
      updateTransactionDto,
    );
  }

  @Delete(':id')
  async removeTransaction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return await this.transactionService.deleteTransaction(user.userId, id);
  }
}
