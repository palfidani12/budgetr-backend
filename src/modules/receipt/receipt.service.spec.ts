import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Receipt } from 'src/database/typeorm-entities/receipt.entity';
import { User } from 'src/database/typeorm-entities/user.entity';
import { CategoryService } from 'src/modules/category/category.service';
import { ReceiptService } from './receipt.service';
import { ReceiptScannerService } from './receipt-scanner.service';

describe('ReceiptService', () => {
  let service: ReceiptService;
  const userId = 'user-1';
  const receiptRepository = {
    create: jest.fn((fields: object) => fields),
    save: jest.fn((fields: object) =>
      Promise.resolve({ id: 'receipt-1', ...fields }),
    ),
    findOneBy: jest.fn(),
  };
  const userRepository = { findOneBy: jest.fn() };
  const scanner = { scan: jest.fn() };
  const categoryService = { findTree: jest.fn(), suggestForVendor: jest.fn() };
  const file = (
    overrides: Partial<{ mimetype: string; size: number }> = {},
  ) => ({
    buffer: Buffer.from('jpeg'),
    mimetype: 'image/jpeg',
    size: 1000,
    ...overrides,
  });
  const extraction = () => ({
    isReceipt: true,
    merchantName: 'Lidl',
    purchasedAt: '2026-11-20',
    currency: 'EUR',
    total: 45.2,
    subtotal: null,
    tax: null,
    tip: null,
    paymentMethod: null,
    lineItems: [],
    suggestedCategoryId: 'model-pick',
    warnings: [],
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        ReceiptService,
        { provide: getRepositoryToken(Receipt), useValue: receiptRepository },
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: ReceiptScannerService, useValue: scanner },
        { provide: CategoryService, useValue: categoryService },
      ],
    }).compile();
    service = module.get(ReceiptService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    userRepository.findOneBy.mockResolvedValue({
      id: userId,
      country: 'HU',
      baseCurrency: 'EUR',
    });
    categoryService.findTree.mockResolvedValue([
      {
        id: 'food',
        name: 'Food',
        kind: 'expense',
        children: [{ id: 'groceries', name: 'Groceries' }],
      },
      { id: 'salary', name: 'Salary', kind: 'income', children: [] },
    ]);
    scanner.scan.mockResolvedValue(extraction());
    categoryService.suggestForVendor.mockResolvedValue(null);
  });

  it('should reject a missing file, unsupported types and oversized photos', async () => {
    await expect(service.scan(userId, undefined)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.scan(userId, file({ mimetype: 'image/heic' })),
    ).rejects.toThrow(UnsupportedMediaTypeException);
    await expect(
      service.scan(userId, file({ size: 6 * 1024 * 1024 })),
    ).rejects.toThrow(PayloadTooLargeException);
    expect(scanner.scan).not.toHaveBeenCalled();
  });

  it('should offer only spending categories, with full paths', async () => {
    await service.scan(userId, file());

    expect(scanner.scan).toHaveBeenCalledWith(
      expect.any(Buffer),
      'image/jpeg',
      {
        categories: [
          { id: 'food', path: 'Food' },
          { id: 'groceries', path: 'Food > Groceries' },
        ],
        country: 'HU',
        baseCurrency: 'EUR',
      },
    );
  });

  it("should keep the model's category when the merchant is new", async () => {
    const result = await service.scan(userId, file());

    expect(result).toEqual(
      expect.objectContaining({
        receiptId: 'receipt-1',
        categorySource: 'model',
      }),
    );
    expect(result.extraction.suggestedCategoryId).toBe('model-pick');
  });

  it('should prefer the category the user used for this merchant before', async () => {
    categoryService.suggestForVendor.mockResolvedValue({ id: 'groceries' });

    const result = await service.scan(userId, file());

    expect(categoryService.suggestForVendor).toHaveBeenCalledWith(
      userId,
      'Lidl',
    );
    expect(result.categorySource).toBe('history');
    expect(result.extraction.suggestedCategoryId).toBe('groceries');
  });

  it('should store the photo and what was read from it', async () => {
    await service.scan(userId, file());

    expect(receiptRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        user: { id: userId },
        mimeType: 'image/jpeg',
        image: expect.any(Buffer) as Buffer,
        extraction: expect.objectContaining({ merchantName: 'Lidl' }) as object,
      }),
    );
  });

  it('should accept a PDF invoice and store it as a PDF', async () => {
    await service.scan(userId, file({ mimetype: 'application/pdf' }));

    expect(receiptRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: 'application/pdf' }),
    );
  });
});
