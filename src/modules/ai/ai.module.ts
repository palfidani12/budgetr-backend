import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

export const GEMINI_CLIENT = Symbol('GEMINI_CLIENT');

/** The Gemini client, or null when GEMINI_API_KEY is missing (the rest of the app still runs). */
@Module({
  providers: [
    {
      provide: GEMINI_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const apiKey = config.get<string>('GEMINI_API_KEY');
        return apiKey ? new GoogleGenAI({ apiKey }) : null;
      },
    },
  ],
  exports: [GEMINI_CLIENT],
})
export class AiModule {}

/** The HTTP status of a failed Gemini call, if it got that far. */
export const httpStatusOf = (error: unknown): number | undefined => {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
};

/** A zod schema as the plain JSON Schema Gemini's structured output takes. */
export const jsonSchemaOf = (schema: z.ZodType) => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { $schema, ...rest } = z.toJSONSchema(schema);
  return rest;
};

/** The model's JSON answer checked against the schema, or null. */
export const parseJson = <T extends z.ZodType>(
  text: string | undefined,
  schema: T,
): z.infer<T> | null => {
  if (!text) return null;
  try {
    const result = schema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
};
