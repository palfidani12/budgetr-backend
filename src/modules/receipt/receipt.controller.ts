import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  AuthenticatedUser,
  CurrentUser,
} from 'src/modules/auth/current-user.decorator';
import { MAX_RECEIPT_BYTES, ReceiptService } from './receipt.service';

@Controller('receipts')
export class ReceiptController {
  constructor(private receiptService: ReceiptService) {}

  /**
   * multipart/form-data with the photo or PDF in an "image" field. Reads the
   * receipt and returns the data for the user to review; nothing is filed
   * until they save a transaction with the returned receiptId.
   */
  @Post('scan')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: MAX_RECEIPT_BYTES } }),
  )
  async scan(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return await this.receiptService.scan(user.userId, file);
  }

  @Get(':id')
  async findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return await this.receiptService.findOwned(user.userId, id);
  }

  @Get(':id/image')
  async image(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { mimeType, image } = await this.receiptService.getImage(
      user.userId,
      id,
    );
    return new StreamableFile(image, {
      type: mimeType,
      disposition: 'inline',
    });
  }
}
