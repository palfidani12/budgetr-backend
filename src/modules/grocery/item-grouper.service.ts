import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { GoogleGenAI } from '@google/genai';
import { Repository } from 'typeorm';
import { z } from 'zod';
import { GroceryGroup } from 'src/database/typeorm-entities/grocery-group.entity';
import { TransactionItem } from 'src/database/typeorm-entities/transaction-item.entity';
import {
  GEMINI_CLIENT,
  jsonSchemaOf,
  parseJson,
} from 'src/modules/ai/ai.module';

export const GROUPER_MODEL = 'gemini-3.5-flash-lite';

const AnswerSchema = z.object({
  items: z.array(
    z.object({
      index: z.number().int(),
      groupId: z
        .string()
        .nullable()
        .describe('id from the group list, or null when unsure'),
    }),
  ),
});

const SYSTEM_PROMPT = `You sort shopping receipt lines into a person's grocery groups. The person can correct every answer, so return null for a line you can't place with reasonable confidence rather than guessing.

- Receipt lines are short and often abbreviated or in the shop's language (e.g. Hungarian "TEJ 2,8% 1L" is milk, "COCA COLA 1,75L" a soft drink). Recognize the product behind them.
- The person's own past choices are listed; follow them for the same or a very similar product.
- Every groupId must be an id from the list. Answer for every index.`;

export const normalizeItem = (description: string) =>
  description.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Groups for shopping items: the group the user gave the same item before,
 * then Gemini for the rest. Never throws when Gemini fails: items just stay
 * ungrouped.
 */
@Injectable()
export class ItemGrouperService {
  private readonly logger = new Logger(ItemGrouperService.name);

  constructor(
    @InjectRepository(TransactionItem)
    private itemRepository: Repository<TransactionItem>,
    @Inject(GEMINI_CLIENT) private readonly client: GoogleGenAI | null,
  ) {}

  /** One group id (or null) per description, in order. */
  async suggest(
    userId: string,
    descriptions: string[],
    groups: GroceryGroup[],
  ): Promise<(string | null)[]> {
    if (descriptions.length === 0 || groups.length === 0) {
      return descriptions.map(() => null);
    }
    const history = await this.groupsByItem(userId);
    const known = new Set(groups.map((group) => group.id));
    const result = descriptions.map((d) => {
      const id = history.get(normalizeItem(d));
      return id && known.has(id) ? id : null;
    });

    const unknown = descriptions
      .map((description, index) => ({ description, index }))
      .filter((item) => result[item.index] === null);
    if (unknown.length === 0 || !this.client) return result;

    const names = new Map(groups.map((g) => [g.id, g.name]));
    const examples = [...history]
      .filter(([, id]) => names.has(id))
      .slice(0, 150)
      .map(([item, id]) => `${item} → ${names.get(id)}`);
    try {
      const interaction = await this.client.interactions.create({
        model: GROUPER_MODEL,
        store: false,
        system_instruction: SYSTEM_PROMPT,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: jsonSchemaOf(AnswerSchema),
        },
        input: [
          'Groups (id | name):',
          ...groups.map((g) => `${g.id} | ${g.name}`),
          '',
          'Past choices (item → group):',
          ...(examples.length ? examples : ['(none yet)']),
          '',
          'Receipt lines (index | text):',
          ...unknown.map((u) => `${u.index} | ${u.description}`),
        ].join('\n'),
      });
      const answers =
        parseJson(interaction.output_text, AnswerSchema)?.items ?? [];
      for (const answer of answers) {
        if (
          answer.groupId &&
          known.has(answer.groupId) &&
          answer.index >= 0 &&
          answer.index < result.length &&
          result[answer.index] === null
        ) {
          result[answer.index] = answer.groupId;
        }
      }
    } catch (error) {
      this.logger.warn(
        `Grouping items failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return result;
  }

  /** The group last used for each item description, most recent first. */
  private async groupsByItem(userId: string) {
    // shortcut: reads every grouped item; fine for one person's receipts
    const rows = await this.itemRepository
      .createQueryBuilder('i')
      .innerJoin('i.transaction', 't')
      .innerJoin('t.moneyPocket', 'mp')
      .innerJoin('i.group', 'g')
      .select('i.description', 'description')
      .addSelect('g.id', 'groupId')
      .where('mp.userId = :userId', { userId })
      .orderBy('i.updatedAt', 'DESC')
      .getRawMany<{ description: string; groupId: string }>();
    const byItem = new Map<string, string>();
    for (const row of rows) {
      const item = normalizeItem(row.description);
      if (!byItem.has(item)) byItem.set(item, row.groupId);
    }
    return byItem;
  }
}
