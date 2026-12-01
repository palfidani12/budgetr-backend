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
import { CreateTransferDto } from './dto/create-transfer.dto';
import { LinkTransfersDto } from './dto/link-transfers.dto';
import { TransferService } from './transfer.service';

@Controller('transfer')
export class TransferController {
  constructor(private transferService: TransferService) {}

  @Post()
  async createTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Body() createTransferDto: CreateTransferDto,
  ) {
    return await this.transferService.createTransfer(
      user.userId,
      createTransferDto,
    );
  }

  /** Pairs of regular transactions that look like transfers between the user's accounts. */
  @Get('suggestions')
  async suggestTransfers(@CurrentUser() user: AuthenticatedUser) {
    return await this.transferService.suggestTransfers(user.userId);
  }

  @Post('link')
  async linkTransfers(
    @CurrentUser() user: AuthenticatedUser,
    @Body() { pairs }: LinkTransfersDto,
  ) {
    return await this.transferService.linkTransfers(user.userId, pairs);
  }

  @Post(':transferId/unlink')
  async unlinkTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('transferId', ParseUUIDPipe) transferId: string,
  ) {
    return await this.transferService.unlinkTransfer(user.userId, transferId);
  }

  @Delete(':transferId')
  async deleteTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('transferId', ParseUUIDPipe) transferId: string,
  ) {
    return await this.transferService.deleteTransfer(user.userId, transferId);
  }
}
