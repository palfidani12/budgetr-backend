import Anthropic from '@anthropic-ai/sdk';
import {
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  RECEIPT_MODEL,
  ReceiptScannerService,
  ScanContext,
} from './receipt-scanner.service';

describe('ReceiptScannerService', () => {
  const parse = jest.fn();
  const client = { beta: { messages: { parse } } } as unknown as Anthropic;
  const service = new ReceiptScannerService(client);
  const image = Buffer.from('fake-jpeg');
  const context: ScanContext = {
    categories: [
      { id: 'groceries', path: 'Food & Dining > Groceries' },
      { id: 'fuel', path: 'Transportation > Fuel' },
    ],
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
      { description: ' Milk ', quantity: 2, unitPrice: 399, totalPrice: 798 },
    ],
    suggestedCategoryId: 'groceries',
    warnings: [],
    ...overrides,
  });

  beforeEach(() => parse.mockReset());

  it('should refuse to run without an API key', async () => {
    await expect(
      new ReceiptScannerService(null).scan(image, 'image/jpeg', context),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('should send the photo and categories, and use structured output with a refusal fallback', async () => {
    parse.mockResolvedValue({
      stop_reason: 'end_turn',
      parsed_output: output(),
    });

    await service.scan(image, 'image/jpeg', context);

    type SentRequest = {
      model: string;
      fallbacks: unknown;
      betas: string[];
      output_config: { format: unknown };
      messages: { content: [{ source: unknown }, { text: string }] }[];
    };
    const request = (parse.mock.calls as [SentRequest][])[0][0];
    expect(request.model).toBe(RECEIPT_MODEL);
    expect(request.fallbacks).toBe('default');
    expect(request.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(request.output_config.format).toBeDefined();
    const [imageBlock, textBlock] = request.messages[0].content;
    expect(imageBlock.source).toEqual({
      type: 'base64',
      media_type: 'image/jpeg',
      data: image.toString('base64'),
    });
    expect(textBlock.text).toContain('groceries | Food & Dining > Groceries');
    expect(textBlock.text).toContain('Country hint: HU');
  });

  it('should normalize what the model returns', async () => {
    parse.mockResolvedValue({
      stop_reason: 'end_turn',
      parsed_output: output(),
    });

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
    parse.mockResolvedValue({
      stop_reason: 'end_turn',
      parsed_output: output({
        currency: 'Forint',
        purchasedAt: '20/11/2026',
        suggestedCategoryId: 'not-a-real-id',
        total: -12.5,
      }),
    });

    const result = await service.scan(image, 'image/jpeg', context);

    expect(result.currency).toBeNull();
    expect(result.purchasedAt).toBeNull();
    expect(result.suggestedCategoryId).toBeNull();
    expect(result.total).toBe(12.5);
    expect(result.warnings).toHaveLength(2);
  });

  it('should keep per-item categories only when they are on the list', async () => {
    parse.mockResolvedValue({
      stop_reason: 'end_turn',
      parsed_output: output({
        lineItems: [
          {
            description: 'Milk',
            quantity: 1,
            unitPrice: 1,
            totalPrice: 1,
            categoryId: 'groceries',
          },
          {
            description: 'Diesel',
            quantity: 1,
            unitPrice: 2,
            totalPrice: 2,
            categoryId: 'made-up',
          },
        ],
      }),
    });

    const result = await service.scan(image, 'image/jpeg', context);

    expect(result.lineItems.map((item) => item.categoryId)).toEqual([
      'groceries',
      null,
    ]);
  });

  it('should report an unreadable image when the model declines', async () => {
    parse.mockResolvedValue({ stop_reason: 'refusal', parsed_output: null });

    await expect(service.scan(image, 'image/jpeg', context)).rejects.toThrow(
      UnprocessableEntityException,
    );
  });

  it('should turn rate limits into a retryable 503', async () => {
    parse.mockRejectedValue(
      new Anthropic.RateLimitError(429, undefined, 'slow down', new Headers()),
    );

    await expect(service.scan(image, 'image/jpeg', context)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
