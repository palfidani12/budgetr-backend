import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { isISO4217CurrencyCode } from 'class-validator';
import { z } from 'zod';
import { ReceiptExtraction } from 'src/database/typeorm-entities/receipt.entity';

export const ANTHROPIC_CLIENT = Symbol('ANTHROPIC_CLIENT');

export const RECEIPT_MODEL = 'claude-opus-5-5';

export type ScannableImageType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/gif';

export type CategoryOption = {
  id: string;
  /** "Food & Dining > Groceries" for subcategories. */
  path: string;
};

export type ScanContext = {
  categories: CategoryOption[];
  /** The user's country as they entered it, a hint for currency and date formats. */
  country: string | null;
  baseCurrency: string;
};

// Structured outputs need every property present, so optional values are
// nullable instead.
const ReceiptSchema = z.object({
  isReceipt: z
    .boolean()
    .describe('false if the image is not a receipt or invoice for a purchase'),
  merchantName: z
    .string()
    .nullable()
    .describe('Store or business name as a person would say it, e.g. "Lidl"'),
  purchasedAt: z
    .string()
    .nullable()
    .describe(
      'Purchase date as YYYY-MM-DD, or YYYY-MM-DDTHH:mm when a time is printed',
    ),
  currency: z.string().nullable().describe('ISO 4217 code, e.g. EUR, HUF, USD'),
  total: z
    .number()
    .nullable()
    .describe('Final amount paid, including tax and tip'),
  subtotal: z.number().nullable(),
  tax: z.number().nullable(),
  tip: z.number().nullable(),
  paymentMethod: z.string().nullable().describe('e.g. "Cash", "Visa ****1234"'),
  lineItems: z.array(
    z.object({
      description: z.string(),
      quantity: z.number().nullable(),
      unitPrice: z.number().nullable(),
      totalPrice: z.number().nullable(),
      categoryId: z
        .string()
        .nullable()
        .describe(
          'id of the category from the list that fits this item, or null',
        ),
    }),
  ),
  suggestedCategoryId: z
    .string()
    .nullable()
    .describe('id of the best matching category from the list, or null'),
  warnings: z
    .array(z.string())
    .describe(
      'Short notes on anything unreadable, ambiguous or inconsistent, for the user to check',
    ),
});

const SYSTEM_PROMPT = `You read photos of shop receipts for a personal finance app. The user reviews your result before anything is saved, so accuracy matters more than completeness: when a value is unreadable or ambiguous, return null and say why in warnings rather than guessing.

How to read the receipt:
- Amounts are plain numbers with a decimal point (write 1234.5, not "1.234,50"). Receipts may use a decimal comma or thousands separators; convert them.
- total is what the customer actually paid, including tax, tip and any discounts. If the printed total and the sum of the line items disagree, keep the printed total and add a warning.
- purchasedAt is the date printed on the receipt, written as YYYY-MM-DD, plus THH:mm when a time is printed. Use the country hint to read day/month order.
- currency comes from symbols, codes or the shop's country. If you can't tell, return null.
- lineItems are the purchased products in printed order. Leave out totals, tax lines and payment lines.
- suggestedCategoryId must be one of the ids in the category list, choosing the most specific category that fits the purchase as a whole. Return null if none fits.
- Each line item's categoryId follows the same rule for that item alone, so a mixed shop (food and cleaning products, say) can be split. Use the same id as suggestedCategoryId when an item fits it.
- If the image isn't a receipt, set isReceipt to false and leave the other fields null or empty.`;

const round2 = (value: number | null) =>
  value === null || !Number.isFinite(value)
    ? null
    : Math.round(value * 100) / 100;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;

/** Sends a receipt photo to Claude and returns validated, structured data. */
@Injectable()
export class ReceiptScannerService {
  private readonly logger = new Logger(ReceiptScannerService.name);

  constructor(
    @Inject(ANTHROPIC_CLIENT) private readonly client: Anthropic | null,
  ) {}

  get isConfigured() {
    return this.client !== null;
  }

  async scan(
    image: Buffer,
    mimeType: ScannableImageType,
    context: ScanContext,
  ): Promise<ReceiptExtraction> {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'Receipt scanning is not set up: ANTHROPIC_API_KEY is missing on the server',
      );
    }

    const categoryList = context.categories.length
      ? context.categories.map((c) => `${c.id} | ${c.path}`).join('\n')
      : '(none)';

    let parsed: z.infer<typeof ReceiptSchema> | null;
    let stopReason: string | null;
    try {
      const response = await this.client.beta.messages.parse({
        model: RECEIPT_MODEL,
        max_tokens: 16000,
        // If a safety classifier declines, retry on a fallback model in the same call
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: {
          effort: 'medium',
          format: betaZodOutputFormat(ReceiptSchema),
        },
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mimeType,
                  data: image.toString('base64'),
                },
              },
              {
                type: 'text',
                text: [
                  `Country hint: ${context.country || 'unknown'}`,
                  `The user's main currency: ${context.baseCurrency}`,
                  'Categories (id | name):',
                  categoryList,
                ].join('\n'),
              },
            ],
          },
        ],
      });
      parsed = response.parsed_output;
      stopReason = response.stop_reason;
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) {
        throw new ServiceUnavailableException(
          'Receipt scanning is busy right now. Please try again in a minute.',
        );
      }
      if (error instanceof Anthropic.AuthenticationError) {
        this.logger.error('Anthropic rejected the API key');
        throw new ServiceUnavailableException(
          'Receipt scanning is not set up correctly on the server',
        );
      }
      if (error instanceof Anthropic.BadRequestError) {
        this.logger.warn(`Receipt scan rejected: ${error.message}`);
        throw new UnprocessableEntityException(
          'This image could not be read. Try a clearer photo.',
        );
      }
      if (error instanceof Anthropic.APIError) {
        this.logger.error(
          `Receipt scan failed: ${error.status} ${error.message}`,
        );
        throw new ServiceUnavailableException(
          'Receipt scanning failed. Please try again.',
        );
      }
      throw error;
    }

    if (stopReason === 'refusal' || !parsed) {
      this.logger.warn(
        `Receipt scan returned no result (stop_reason: ${stopReason})`,
      );
      throw new UnprocessableEntityException(
        'This image could not be read. Try a clearer photo.',
      );
    }

    return this.clean(parsed, context);
  }

  /** Never trust model output blindly: normalize and drop invalid values. */
  private clean(
    raw: z.infer<typeof ReceiptSchema>,
    context: ScanContext,
  ): ReceiptExtraction {
    const warnings = [...raw.warnings];

    const currency = raw.currency?.trim().toUpperCase() ?? null;
    const validCurrency =
      currency && isISO4217CurrencyCode(currency) ? currency : null;
    if (currency && !validCurrency) {
      warnings.push(`Unrecognized currency "${raw.currency}"`);
    }

    let purchasedAt = raw.purchasedAt?.trim() ?? null;
    if (
      purchasedAt &&
      (!DATE_PATTERN.test(purchasedAt) ||
        Number.isNaN(new Date(purchasedAt).getTime()))
    ) {
      warnings.push(`Could not understand the date "${raw.purchasedAt}"`);
      purchasedAt = null;
    }

    const categoryIds = new Set(context.categories.map((c) => c.id));
    const suggestedCategoryId =
      raw.suggestedCategoryId && categoryIds.has(raw.suggestedCategoryId)
        ? raw.suggestedCategoryId
        : null;

    const total = round2(raw.total);
    return {
      isReceipt: raw.isReceipt,
      merchantName: raw.merchantName?.trim() || null,
      purchasedAt,
      currency: validCurrency,
      // A receipt total is money spent; the sign is applied when saving
      total: total === null ? null : Math.abs(total),
      subtotal: round2(raw.subtotal),
      tax: round2(raw.tax),
      tip: round2(raw.tip),
      paymentMethod: raw.paymentMethod?.trim() || null,
      lineItems: raw.lineItems.map((item) => ({
        description: item.description.trim(),
        quantity: item.quantity,
        unitPrice: round2(item.unitPrice),
        totalPrice: round2(item.totalPrice),
        categoryId:
          item.categoryId && categoryIds.has(item.categoryId)
            ? item.categoryId
            : null,
      })),
      suggestedCategoryId,
      warnings,
    };
  }
}
