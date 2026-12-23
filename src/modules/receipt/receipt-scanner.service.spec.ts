import { GoogleGenAI } from '@google/genai';
import {
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  RECEIPT_FALLBACK_MODEL,
  RECEIPT_MODEL,
  RECEIPT_TIMEOUT_MS,
  ReceiptScannerService,
  ScanContext,
} from './receipt-scanner.service';

describe('ReceiptScannerService', () => {
  const create = jest.fn();
  const client = { interactions: { create } } as unknown as GoogleGenAI;
  /** What Gemini sends back: the answer as JSON text. */
  const answer = (value: unknown) => ({ output_text: JSON.stringify(value) });
  const service = new ReceiptScannerService(client);
  const image = Buffer.from('fake-jpeg');
  const context: ScanContext = {
    categories: [
      { id: 'groceries', path: 'Food & Dining > Groceries' },
      { id: 'fuel', path: 'Transportation > Fuel' },
    ],
    groups: [{ id: 'dairy', name: 'Dairy' }],
    country: 'HU',
    baseCurrency: 'HUF',
  };
  const output = (overrides: Record<string, unknown> = {}) => ({
    isReceipt: true,
    merchantName: '  Lidl ',
    purchasedAt: '2026-11-20T18:42',
    currency: 'huf',
    total: 4590.004,
    subtotal: null,
    tax: 975,
    tip: null,
    paymentMethod: 'Visa ****1234',
    lineItems: [
      {
        description: ' Milk ',
        quantity: 2,
        unitPrice: 399,
        totalPrice: 798,
        groupId: null,
      },
    ],
    suggestedCategoryId: 'groceries',
    warnings: [],
    ...overrides,
  });

  beforeEach(() => create.mockReset());

  it('should refuse to run without an API key', async () => {
    await expect(
      new ReceiptScannerService(null).scan(image, 'image/jpeg', context),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('should send the photo and categories, ask for JSON, and not store the request', async () => {
    create.mockResolvedValue(answer(output()));

    await service.scan(image, 'image/jpeg', context);

    type SentRequest = {
      model: string;
      store: boolean;
      system_instruction: string;
      response_format: { mime_type: string; schema: { type: string } };
      api_version: string;
      input: [
        { text: string },
        { type: string; data: string; mime_type: string },
      ];
    };
    const [[request]] = create.mock.calls as [[SentRequest]];
    expect(request.model).toBe(RECEIPT_MODEL);
    expect(request.api_version).toBe('v1beta');
    expect(request.store).toBe(false);
    expect(request.system_instruction).toContain('receipts');
    expect(request.response_format.mime_type).toBe('application/json');
    expect(request.response_format.schema.type).toBe('object');
    const [textBlock, imageBlock] = request.input;
    expect(imageBlock).toEqual({
      type: 'image',
      mime_type: 'image/jpeg',
      data: image.toString('base64'),
    });
    expect(textBlock.text).toContain('groceries | Food & Dining > Groceries');
    expect(textBlock.text).toContain('Country hint: HU');
  });

  it('should send a PDF as a document', async () => {
    create.mockResolvedValue(answer(output()));

    await service.scan(image, 'application/pdf', context);

    const [[request]] = create.mock.calls as [
      [{ input: unknown[]; api_version?: string }],
    ];
    expect(request.api_version).toBe('v1beta');
    expect(request.input[1]).toEqual({
      type: 'document',
      mime_type: 'application/pdf',
      data: image.toString('base64'),
    });
  });

  it('should normalize what the model returns', async () => {
    create.mockResolvedValue(answer(output()));

    const result = await service.scan(image, 'image/jpeg', context);

    expect(result).toEqual(
      expect.objectContaining({
        merchantName: 'Lidl',
        currency: 'HUF',
        total: 4590,
        purchasedAt: '2026-11-20T18:42',
        suggestedCategoryId: 'groceries',
      }),
    );
    expect(result.lineItems[0].description).toBe('Milk');
  });

  it('should drop invalid values and explain why', async () => {
    create.mockResolvedValue(
      answer(
        output({
          currency: 'Forint',
          purchasedAt: '20/11/2026',
          suggestedCategoryId: 'not-a-real-id',
          total: -12.5,
        }),
      ),
    );

    const result = await service.scan(image, 'image/jpeg', context);

    expect(result.currency).toBeNull();
    expect(result.purchasedAt).toBeNull();
    expect(result.suggestedCategoryId).toBeNull();
    expect(result.total).toBe(12.5);
    expect(result.warnings).toHaveLength(2);
  });

  it('should keep per-item groups only when they are on the list', async () => {
    create.mockResolvedValue(
      answer(
        output({
          lineItems: [
            {
              description: 'Milk',
              quantity: 1,
              unitPrice: 1,
              totalPrice: 1,
              groupId: 'dairy',
            },
            {
              description: 'Diesel',
              quantity: 1,
              unitPrice: 2,
              totalPrice: 2,
              groupId: 'made-up',
            },
          ],
        }),
      ),
    );

    const result = await service.scan(image, 'image/jpeg', context);

    expect(result.lineItems.map((item) => item.groupId)).toEqual([
      'dairy',
      null,
    ]);
  });

  it('should take a discount line off the item above it, and drop a whole-receipt one', async () => {
    const item = (description: string, totalPrice: number, quantity = 1) => ({
      description,
      quantity,
      unitPrice: totalPrice / quantity,
      totalPrice,
      groupId: null,
    });
    create.mockResolvedValue(
      answer(
        output({
          lineItems: [
            item('Coupon', -100),
            item('Milk', 798, 2),
            item('Lidl Plus discount', -198),
            item('Bread', 450),
          ],
        }),
      ),
    );

    const result = await service.scan(image, 'image/jpeg', context);

    expect(
      result.lineItems.map(({ description, unitPrice, totalPrice }) => ({
        description,
        unitPrice,
        totalPrice,
      })),
    ).toEqual([
      { description: 'Milk', unitPrice: 300, totalPrice: 600 },
      { description: 'Bread', unitPrice: 450, totalPrice: 450 },
    ]);
    expect(result.warnings).toEqual([
      expect.stringContaining('"Coupon" looked like a discount'),
    ]);
  });

  it('should report an unreadable image when the answer is missing or not valid', async () => {
    create.mockResolvedValue({ output_text: undefined });
    await expect(service.scan(image, 'image/jpeg', context)).rejects.toThrow(
      UnprocessableEntityException,
    );

    create.mockResolvedValue({ output_text: '{"isReceipt": true' });
    await expect(service.scan(image, 'image/jpeg', context)).rejects.toThrow(
      UnprocessableEntityException,
    );
  });

  it('should turn rate limits into a retryable 503', async () => {
    create.mockRejectedValue(
      Object.assign(new Error('quota exceeded'), { status: 429 }),
    );

    await expect(service.scan(image, 'image/jpeg', context)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('should time out without SDK retries, and try the fallback model when the main one is busy or slow', async () => {
    const models = () =>
      (create.mock.calls as [{ model: string }][]).map(([r]) => r.model);
    for (const failure of [
      Object.assign(new Error('high demand'), { status: 503 }),
      new Error('Request timed out'),
    ]) {
      create.mockReset();
      create
        .mockRejectedValueOnce(failure)
        .mockResolvedValueOnce(answer(output()));

      const result = await service.scan(image, 'image/jpeg', context);

      expect(result.merchantName).toBe('Lidl');
      expect(models()).toEqual([RECEIPT_MODEL, RECEIPT_FALLBACK_MODEL]);
      expect(create).toHaveBeenNthCalledWith(1, expect.anything(), {
        timeout: RECEIPT_TIMEOUT_MS,
        maxRetries: 0,
      });
    }
  });

  it('should not try the fallback model for a rejected file', async () => {
    create.mockRejectedValue(
      Object.assign(new Error('bad image'), { status: 400 }),
    );

    await expect(service.scan(image, 'image/jpeg', context)).rejects.toThrow(
      UnprocessableEntityException,
    );
    expect(create).toHaveBeenCalledTimes(1);
  });
});
