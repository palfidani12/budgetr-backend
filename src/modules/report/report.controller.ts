import { Controller, Get, Query } from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from 'src/modules/auth/current-user.decorator';
import { CashflowQueryDto } from './dto/cashflow-query.dto';
import { ReportService } from './report.service';

@Controller('report')
export class ReportController {
  constructor(private reportService: ReportService) {}

  @Get('cashflow')
  async cashflow(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: CashflowQueryDto,
  ) {
    return await this.reportService.cashflow(
      user.userId,
      query.months,
      query.timeZone,
    );
  }
}
