import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

const isProduction = process.env.NODE_ENV === 'production';

dotenv.config({
  path: path.resolve(__dirname, '../../.env'),
  override: !isProduction,
});
dotenv.config();

export function parseGeminiApiKeys(
  keysCsv?: string | null,
  singleKey?: string | null
): string[] {
  const rawParts = [
    ...(keysCsv ?? '').split(','),
    singleKey ?? '',
  ];

  const cleaned = rawParts
    .map((part) => part.trim().replace(/^["']|["']$/g, '').trim())
    .filter((part) => part.length > 0);

  return Array.from(new Set(cleaned));
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required (Neon pooled connection string)'),
  DIRECT_URL: z
    .string()
    .min(1, 'DIRECT_URL is required (Neon direct connection string)'),
  JWT_SECRET: isProduction
    ? z.string().min(32, 'JWT_SECRET must be at least 32 characters in production')
    : z.string().min(1).default('riskpulse-dev-secret-change-in-production'),
  JWT_EXPIRES_IN: z.string().min(1).default('1d'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:3000'),
  GEMINI_API_KEYS: z
    .string()
    .optional()
    .transform((v) => (v ?? '').trim()),
  GEMINI_API_KEY: z
    .string()
    .optional()
    .transform((v) => (v ?? '').trim()),
  GEMINI_MODEL: z
    .string()
    .optional()
    .transform((v) => {
      const cleaned = (v ?? '').trim();
      return cleaned.length > 0 ? cleaned : 'gemini-3.8-flash';
    }),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    '❌ Invalid environment variables:',
    JSON.stringify(parsed.error.flatten().fieldErrors, null, 2)
  );
  process.exit(1);
}

const parsedOrigins = parsed.data.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (!isProduction && !parsedOrigins.includes('http://localhost:3000')) {
  parsedOrigins.push('http://localhost:3000');
}

const geminiApiKeys = parseGeminiApiKeys(
  parsed.data.GEMINI_API_KEYS,
  parsed.data.GEMINI_API_KEY
);

export const env = {
  ...parsed.data,
  geminiApiKeys,
  corsOrigins: Array.from(new Set(parsedOrigins)),
};
