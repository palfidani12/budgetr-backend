import {
  Body,
  Controller,
  Delete,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from 'src/modules/auth/current-user.decorator';
import { CreateTransferDto } from './dto/create-transfer.dto';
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

  @Delete(':transferId')
  async deleteTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('transferId', ParseUUIDPipe) transferId: string,
  ) {
    return await this.transferService.deleteTransfer(user.userId, transferId);
  }
}
