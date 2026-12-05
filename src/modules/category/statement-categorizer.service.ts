import { Inject, Injectable, Logger } from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { CategoryKind } from 'src/database/enums/category-kind.enum';
import {
  GEMINI_CLIENT,
  jsonSchemaOf,
  parseJson,
} from 'src/modules/ai/ai.module';
import { CategoryService } from './category.service';
import { SuggestItemDto } from './dto/suggest-bulk.dto';

/** Fast and cheap; picking from a list doesn't need the bigger model. */
export const CATEGORIZER_MODEL = 'gemini-3.5-flash-lite';

export type CategorySuggestion =
  | {
      categoryId: string;
      /** The category used for this exact merchant, or the model's guess. */
      source: 'history' | 'model';
    }
  /** The merchant was filed under several categories lately: nothing is guessed. */
  | { categoryId: null; source: 'varies' }
  | null;

type Option = { id: string; path: string; kind: CategoryKind };

const AnswerSchema = z.object({
  items: z.array(
    z.object({
      index: z.number().int(),
      categoryId: z
        .string()
        .nullable()
        .describe('id from the category list, or null when unsure'),
    }),
  ),
});

const SYSTEM_PROMPT = `You file bank statement lines into a person's budget categories. The person checks every suggestion before saving, so return null for a line you can't place with reasonable confidence rather than guessing.

- Statement descriptions are often noisy: card numbers, terminal ids, city names, "POS" or "CARD PURCHASE" prefixes. Recognize the merchant behind them.
- A negative amount is money spent: choose an expense category. A positive amount is money received: choose an income category (a refund from a shop may use that shop's expense category).
- Prefer the most specific category that fits (a subcategory over its parent).
- The person's own past choices are listed; follow them for the same merchant even when the description is written differently.
- Every categoryId must be an id from the list. Answer for every index.`;

const normalize = (vendor: string) => vendor.trim().toLowerCase();

/**
 * Categories for statement rows: what the user filed the same merchant under
 * before, then Gemini for the rest. Never throws when Gemini fails: rows
 * just stay uncategorized and the user picks.
 */
@Injectable()
export class StatementCategorizerService {
  private readonly logger = new Logger(StatementCategorizerService.name);

  constructor(
    private readonly categoryService: CategoryService,
    @Inject(GEMINI_CLIENT) private readonly client: GoogleGenAI | null,
  ) {}

  async suggest(
    userId: string,
    items: SuggestItemDto[],
  ): Promise<CategorySuggestion[]> {
    const [tree, history] = await Promise.all([
      this.categoryService.findTree(userId),
      this.categoryService.categoriesByVendor(userId),
    ]);
    const options: Option[] = tree.flatMap((parent) => [
      { id: parent.id, path: parent.name, kind: parent.kind },
      ...parent.children.map((child) => ({
        id: child.id,
        path: `${parent.name} > ${child.name}`,
        kind: parent.kind,
      })),
    ]);

    const suggestions: CategorySuggestion[] = items.map((item) => {
      const vendor = normalize(item.description);
      if (!history.has(vendor)) return null;
      const categoryId = history.get(vendor);
      return categoryId
        ? { categoryId, source: 'history' }
        : { categoryId: null, source: 'varies' };
    });

    const unknown = items
      .map((item, index) => ({ ...item, index }))
      .filter((item) => !suggestions[item.index] && item.description.trim());
    if (unknown.length === 0 || options.length === 0 || !this.client) {
      return suggestions;
    }

    const answers = await this.ask(unknown, options, history);
    const byId = new Map(options.map((option) => [option.id, option]));
    for (const answer of answers) {
      const item = items[answer.index];
      const option = answer.categoryId ? byId.get(answer.categoryId) : null;
      // Only an unanswered row, and an id from the list (income for money in, unless a refund)
      if (!item || suggestions[answer.index] || !option) continue;
      if (option.kind === CategoryKind.INCOME && item.amount < 0) continue;
      suggestions[answer.index] = { categoryId: option.id, source: 'model' };
    }
    return suggestions;
  }

  private async ask(
    rows: (SuggestItemDto & { index: number })[],
    options: Option[],
    history: Map<string, string | null>,
  ) {
    const paths = new Map(options.map((option) => [option.id, option.path]));
    // The most recent merchants are enough to show the person's habits
    const examples = [...history]
      .filter((entry): entry is [string, string] => entry[1] !== null)
      .slice(0, 150)
      .map(([vendor, id]) => `${vendor} → ${paths.get(id) ?? '?'}`);

    try {
      const interaction = await this.client!.interactions.create({
        model: CATEGORIZER_MODEL,
        store: false,
        system_instruction: SYSTEM_PROMPT,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: jsonSchemaOf(AnswerSchema),
        },
        input: [
          'Categories (id | name | kind):',
          ...options.map((o) => `${o.id} | ${o.path} | ${o.kind}`),
          '',
          'Past choices (merchant → category):',
          ...(examples.length ? examples : ['(none yet)']),
          '',
          'Statement lines (index | amount | description):',
          ...rows.map((r) => `${r.index} | ${r.amount} | ${r.description}`),
        ].join('\n'),
      });
      return parseJson(interaction.output_text, AnswerSchema)?.items ?? [];
    } catch (error) {
      this.logger.warn(
        `Categorizing statement lines failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }
}
