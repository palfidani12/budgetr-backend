import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from 'src/modules/auth/current-user.decorator';
import { CreateImportRuleDto } from './dto/create-import-rule.dto';
import { ImportRuleService } from './import-rule.service';

@Controller('import-rules')
export class ImportRuleController {
  constructor(private ruleService: ImportRuleService) {}

  @Get()
  async findAll(@CurrentUser() user: AuthenticatedUser) {
    return await this.ruleService.findAll(user.userId);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateImportRuleDto,
  ) {
    return await this.ruleService.create(user.userId, dto);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.ruleService.remove(user.userId, id);
  }

  /** Applies the rule to transactions already saved. */
  @Post(':id/apply')
  async apply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return await this.ruleService.apply(user.userId, id);
  }
}
