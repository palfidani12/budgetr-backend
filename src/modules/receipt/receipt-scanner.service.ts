import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { isISO4217CurrencyCode } from 'class-validator';
import { z } from 'zod';
import { ReceiptExtraction } from 'src/database/typeorm-entities/receipt.entity';
import {
  GEMINI_CLIENT,
  httpStatusOf,
  jsonSchemaOf,
  parseJson,
} from 'src/modules/ai/ai.module';

/** Gemini's strongest Flash model: reading receipts accurately matters here. */
export const RECEIPT_MODEL = 'gemini-3.8-flash';

/** Tried once when RECEIPT_MODEL is overloaded or too slow: less accurate, but rarely busy. */
export const RECEIPT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

/** Per attempt. The SDK's own default waits minutes and retries a busy model on its own. */
export const RECEIPT_TIMEOUT_MS = 45_000;

/** Busy (429, 5xx) or no answer in time (no status): worth trying the fallback model. */
const isRetryable = (error: unknown) => {
  const status = httpStatusOf(error);
  return status === undefined || status === 429 || status >= 500;
};

export type ScannableImageType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/gif'
  | 'application/pdf';

export type CategoryOption = {
  id: string;
  /** "Food & Dining > Groceries" for subcategories. */
  path: string;
};

export type ScanContext = {
  categories: CategoryOption[];
  /** The user's grocery groups (Dairy, Meat, …), for sorting line items. */
  groups: { id: string; name: string }[];
  /** The user's country as they entered it, a hint for currency and date formats. */
  country: string | null;
  baseCurrency: string;
};

// Structured outputs need every property present, so optional values are
// nullable instead.
const ReceiptSchema = z.object({
  isReceipt: z
    .boolean()
    .describe('false if the file is not a receipt or invoice for a purchase'),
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
      groupId: z
        .string()
        .nullable()
        .describe(
          'id of the grocery group from the list that fits this item, or null',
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

const SYSTEM_PROMPT = `You read shop receipts and invoices (photos or PDFs) for a personal finance app. The user reviews your result before anything is saved, so accuracy matters more than completeness: when a value is unreadable or ambiguous, return null and say why in warnings rather than guessing.

How to read the receipt:
- Amounts are plain numbers with a decimal point (write 1234.5, not "1.234,50"). Receipts may use a decimal comma or thousands separators; convert them.
- total is what the customer actually paid, including tax, tip and any discounts. If the printed total and the sum of the line items disagree, keep the printed total and add a warning.
- purchasedAt is the date printed on the receipt, written as YYYY-MM-DD, plus THH:mm when a time is printed. Use the country hint to read day/month order.
- currency comes from symbols, codes or the shop's country. If you can't tell, return null.
- lineItems are the purchased products in printed order. Leave out totals, tax lines and payment lines.
- Item prices are positive and are what was actually paid. When a discount line belongs to one product (printed right under it, or naming it), subtract it from that item: totalPrice is the price after the discount and unitPrice is totalPrice divided by quantity. Do not list that discount as its own line.
- A discount for the whole receipt (a coupon, loyalty points, a percentage off everything) is not a line item. Leave it out; the total already includes it.
- suggestedCategoryId must be one of the ids in the category list, choosing the most specific category that fits the purchase as a whole. Return null if none fits.
- Each line item's groupId is the id from the grocery group list that fits that product (e.g. milk goes in a dairy group). Return null when no group fits or you can't tell what the product is. Line text is often abbreviated or in the shop's language; recognize the product behind it.
- For an invoice, total is the gross amount due (including VAT), purchasedAt is the invoice or fulfilment date (not the due date), and merchantName is the seller, not the buyer.
- If the file isn't a receipt or invoice, set isReceipt to false and leave the other fields null or empty.`;

const round2 = (value: number | null) =>
  value === null || !Number.isFinite(value)
    ? null
    : Math.round(value * 100) / 100;

type RawItem = z.infer<typeof ReceiptSchema>['lineItems'][number];

/**
 * Item prices should be positive and already net of their own discounts.
 * When the model still lists a discount as its own negative line, it's taken
 * off the item above it; one with no item above (a whole-receipt discount)
 * is dropped, and the split shares it out like tax.
 */
export const withDiscountsApplied = (
  items: RawItem[],
  warnings: string[],
): RawItem[] => {
  const result: RawItem[] = [];
  for (const item of items) {
    if (item.totalPrice === null || item.totalPrice >= 0) {
      result.push({ ...item });
      continue;
    }
    const previous = result.findLast((i) => i.totalPrice !== null);
    if (!previous) {
      warnings.push(
        `"${item.description.trim()}" looked like a discount for the whole receipt, so it was left off the items`,
      );
      continue;
    }
    const net = Math.max(0, previous.totalPrice! + item.totalPrice);
    previous.totalPrice = net;
    previous.unitPrice = previous.quantity
      ? net / previous.quantity
      : previous.unitPrice === null
        ? null
        : net;
  }
  return result;
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;

/** Sends a receipt photo or PDF to Gemini and returns validated, structured data. */
@Injectable()
export class ReceiptScannerService {
  private readonly logger = new Logger(ReceiptScannerService.name);

  constructor(
    @Inject(GEMINI_CLIENT) private readonly client: GoogleGenAI | null,
  ) {}

  get isConfigured() {
    return this.client !== null;
  }

  async scan(
    file: Buffer,
    mimeType: ScannableImageType,
    context: ScanContext,
  ): Promise<ReceiptExtraction> {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'Receipt scanning is not set up: GEMINI_API_KEY is missing on the server',
      );
    }

    const isPdf = mimeType === 'application/pdf';
    const categoryList = context.categories.length
      ? context.categories.map((c) => `${c.id} | ${c.path}`).join('\n')
      : '(none)';
    const groupList = context.groups.length
      ? context.groups.map((g) => `${g.id} | ${g.name}`).join('\n')
      : '(none)';

    const client = this.client;
    const ask = (model: string) =>
      client.interactions.create(
        {
          model,
          // v1 of the Interactions API only takes text input; image and document input are v1beta
          api_version: 'v1beta',
          // Don't keep the file on Google's side after answering
          store: false,
          system_instruction: SYSTEM_PROMPT,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: jsonSchemaOf(ReceiptSchema),
          },
          input: [
            {
              type: 'text',
              text: [
                `Country hint: ${context.country || 'unknown'}`,
                `The user's main currency: ${context.baseCurrency}`,
                'Categories (id | name):',
                categoryList,
                'Grocery groups (id | name):',
                groupList,
              ].join('\n'),
            },
            isPdf
              ? {
                  type: 'document',
                  data: file.toString('base64'),
                  mime_type: mimeType,
                }
              : {
                  type: 'image',
                  data: file.toString('base64'),
                  mime_type: mimeType,
                },
          ],
        },
        { timeout: RECEIPT_TIMEOUT_MS, maxRetries: 0 },
      );

    let outputText: string | undefined;
    try {
      const interaction = await ask(RECEIPT_MODEL).catch((error: unknown) => {
        if (!isRetryable(error)) throw error;
        this.logger.warn(
          `${RECEIPT_MODEL} failed (${httpStatusOf(error) ?? 'timeout'}), trying ${RECEIPT_FALLBACK_MODEL}`,
        );
        return ask(RECEIPT_FALLBACK_MODEL);
      });
      outputText = interaction.output_text;
    } catch (error) {
      const status = httpStatusOf(error);
      if (status === 429) {
        throw new ServiceUnavailableException(
          'Receipt scanning is busy right now. Please try again in a minute.',
        );
      }
      if (status === 401 || status === 403) {
        this.logger.error('Gemini rejected the API key');
        throw new ServiceUnavailableException(
          'Receipt scanning is not set up correctly on the server',
        );
      }
      if (status === 400) {
        this.logger.warn(
          `Receipt scan rejected: ${error instanceof Error ? error.message : String(error)}`,
        );
        throw new UnprocessableEntityException(
          'This receipt could not be read. Try a clearer photo or file.',
        );
      }
      this.logger.error(
        `Receipt scan failed: ${status ?? 'no status'} ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        'Receipt scanning failed. Please try again.',
      );
    }

    // Blocked or cut-off answers come back without valid JSON
    const parsed = parseJson(outputText, ReceiptSchema);
    if (!parsed) {
      this.logger.warn('Receipt scan returned no usable result');
      throw new UnprocessableEntityException(
        'This receipt could not be read. Try a clearer photo or file.',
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
    const groupIds = new Set(context.groups.map((g) => g.id));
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
      lineItems: withDiscountsApplied(raw.lineItems, warnings).map((item) => ({
        description: item.description.trim(),
        quantity: item.quantity,
        unitPrice: round2(item.unitPrice),
        totalPrice: round2(item.totalPrice),
        groupId:
          item.groupId && groupIds.has(item.groupId) ? item.groupId : null,
      })),
      suggestedCategoryId,
      warnings,
    };
  }
}
