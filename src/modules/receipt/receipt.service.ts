import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  Receipt,
  ReceiptExtraction,
} from 'src/database/typeorm-entities/receipt.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { CategoryKind } from 'src/database/enums/category-kind.enum';
import { CategoryService } from 'src/modules/category/category.service';
import {
  RECEIPT_MODEL,
  ReceiptScannerService,
  ScannableImageType,
} from './receipt-scanner.service';

/** The Claude API accepts images up to 5 MB. Phones should downscale first. */
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

const SCANNABLE_TYPES: ScannableImageType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

export type ScanResult = {
  receiptId: string;
  extraction: ReceiptExtraction;
  /**
   * Where suggestedCategoryId came from: the category last used for this
   * merchant, the model's guess from the receipt, or nothing.
   */
  categorySource: 'history' | 'model' | null;
};

@Injectable()
export class ReceiptService {
  constructor(
    @InjectRepository(Receipt)
    private receiptRepository: Repository<Receipt>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private scanner: ReceiptScannerService,
    private categoryService: CategoryService,
  ) {}

  async scan(
    userId: string,
    file: { buffer: Buffer; mimetype: string; size: number } | undefined,
  ): Promise<ScanResult> {
    if (!file) {
      throw new BadRequestException('Attach the receipt photo as "image"');
    }
    if (!SCANNABLE_TYPES.includes(file.mimetype as ScannableImageType)) {
      throw new UnsupportedMediaTypeException(
        'Receipt photos must be JPEG, PNG, WebP or GIF',
      );
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      throw new PayloadTooLargeException('Receipt photos must be under 5 MB');
    }

    const [user, tree] = await Promise.all([
      this.userRepository.findOneBy({ id: userId }),
      this.categoryService.findTree(userId),
    ]);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Receipts are purchases, so only spending categories are offered
    const categories = tree
      .filter((parent) => parent.kind === CategoryKind.EXPENSE)
      .flatMap((parent) => [
        { id: parent.id, path: parent.name },
        ...parent.children.map((child) => ({
          id: child.id,
          path: `${parent.name} > ${child.name}`,
        })),
      ]);

    const extraction = await this.scanner.scan(
      file.buffer,
      file.mimetype as ScannableImageType,
      {
        categories,
        country: user.country,
        baseCurrency: user.baseCurrency,
      },
    );

    // What the user filed this merchant under before beats the model's guess
    let categorySource: ScanResult['categorySource'] =
      extraction.suggestedCategoryId ? 'model' : null;
    if (extraction.merchantName) {
      const previous = await this.categoryService.suggestForVendor(
        userId,
        extraction.merchantName,
      );
      if (previous) {
        extraction.suggestedCategoryId = previous.id;
        categorySource = 'history';
      }
    }

    const receipt = await this.receiptRepository.save(
      this.receiptRepository.create({
        user: { id: userId },
        mimeType: file.mimetype,
        image: file.buffer,
        extraction,
        model: RECEIPT_MODEL,
      }),
    );

    return { receiptId: receipt.id, extraction, categorySource };
  }

  async findOwned(userId: string, id: string) {
    const receipt = await this.receiptRepository.findOne({
      where: { id, user: { id: userId } },
      relations: ['transaction'],
    });
    if (!receipt) {
      throw new NotFoundException('Receipt not found');
    }
    return {
      id: receipt.id,
      createdAt: receipt.createdAt,
      extraction: receipt.extraction,
      transactionId: receipt.transaction?.id ?? null,
    };
  }

  async getImage(userId: string, id: string) {
    const receipt = await this.receiptRepository
      .createQueryBuilder('r')
      .addSelect('r.image')
      .where('r.id = :id', { id })
      .andWhere('r.userId = :userId', { userId })
      .getOne();
    if (!receipt) {
      throw new NotFoundException('Receipt not found');
    }
    return { mimeType: receipt.mimeType, image: receipt.image };
  }

  /** A scanned receipt the user owns that isn't attached to a transaction yet. */
  async findAttachable(userId: string, id: string) {
    const receipt = await this.receiptRepository.findOneBy({
      id,
      user: { id: userId },
      transaction: IsNull(),
    });
    if (!receipt) {
      throw new BadRequestException(
        'Receipt not found or already attached to a transaction',
      );
    }
    return receipt;
  }
}
