import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Receipt,
  ReceiptExtraction,
} from 'src/database/typeorm-entities/receipt.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { CategoryKind } from 'src/database/enums/category-kind.enum';
import { CategoryService } from 'src/modules/category/category.service';
import { GroceryService } from 'src/modules/grocery/grocery.service';
import {
  ItemGrouperService,
  normalizeItem,
} from 'src/modules/grocery/item-grouper.service';
import {
  RECEIPT_MODEL,
  ReceiptScannerService,
  ScannableImageType,
} from './receipt-scanner.service';

/** Keeps uploads small; phones downscale photos well below this before sending. */
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

const SCANNABLE_TYPES: ScannableImageType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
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
    private groceryService: GroceryService,
    private itemGrouper: ItemGrouperService,
  ) {}

  async scan(
    userId: string,
    file: { buffer: Buffer; mimetype: string; size: number } | undefined,
  ): Promise<ScanResult> {
    if (!file) {
      throw new BadRequestException(
        'Attach the receipt photo or PDF as "image"',
      );
    }
    if (!SCANNABLE_TYPES.includes(file.mimetype as ScannableImageType)) {
      throw new UnsupportedMediaTypeException(
        'Receipts must be a JPEG, PNG, WebP or GIF photo, or a PDF',
      );
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      throw new PayloadTooLargeException('Receipts must be under 5 MB');
    }

    const [user, tree, groups] = await Promise.all([
      this.userRepository.findOneBy({ id: userId }),
      this.categoryService.findTree(userId),
      this.groceryService.findGroups(userId),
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
        groups: groups.map((g) => ({ id: g.id, name: g.name })),
        country: user.country,
        baseCurrency: user.baseCurrency,
      },
    );

    // The group the user gave the same item before beats the model's guess
    const groupHistory = await this.itemGrouper.groupsByItem(userId);
    const groupIds = new Set(groups.map((g) => g.id));
    for (const item of extraction.lineItems) {
      const previous = groupHistory.get(normalizeItem(item.description));
      if (previous && groupIds.has(previous)) item.groupId = previous;
    }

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
      relations: ['transactions'],
    });
    if (!receipt) {
      throw new NotFoundException('Receipt not found');
    }
    return {
      id: receipt.id,
      createdAt: receipt.createdAt,
      extraction: receipt.extraction,
      transactionIds: receipt.transactions.map((transaction) => transaction.id),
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
}
