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
import { CategoryService } from './category.service';
import { StatementCategorizerService } from './statement-categorizer.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { DeleteCategoryQueryDto } from './dto/delete-category-query.dto';
import { SpendingQueryDto } from './dto/spending-query.dto';
import { SuggestBulkDto } from './dto/suggest-bulk.dto';
import { SuggestCategoryQueryDto } from './dto/suggest-query.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Controller('category')
export class CategoryController {
  constructor(
    private categoryService: CategoryService,
    private statementCategorizer: StatementCategorizerService,
  ) {}

  @Get()
  async findAll(@CurrentUser() user: AuthenticatedUser) {
    return await this.categoryService.findTree(user.userId);
  }

  // Fixed paths are declared before :id so they aren't parsed as ids
  @Get('spending')
  async spending(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SpendingQueryDto,
  ) {
    return await this.categoryService.spendingByCategory(
      user.userId,
      query.from,
      query.to,
    );
  }

  @Get('suggest')
  async suggest(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SuggestCategoryQueryDto,
  ) {
    return {
      category: await this.categoryService.suggestForVendor(
        user.userId,
        query.vendorName,
      ),
    };
  }

  /** One suggestion (or null) per item, in the same order. */
  @Post('suggest-bulk')
  async suggestBulk(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SuggestBulkDto,
  ) {
    return {
      suggestions: await this.statementCategorizer.suggest(
        user.userId,
        dto.items,
      ),
    };
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCategoryDto,
  ) {
    return await this.categoryService.create(user.userId, dto);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return await this.categoryService.update(user.userId, id, dto);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DeleteCategoryQueryDto,
  ) {
    return await this.categoryService.remove(
      user.userId,
      id,
      query.replacementId,
    );
  }
}
