import path from 'path';
import dotenv from 'dotenv';
import {
  GoogleGenAI,
  type GenerateContentConfig,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import { env, parseGeminiApiKeys } from '../config/env';
import { ApiError } from './ApiError';

export const DEFAULT_MODEL_FALLBACK_CHAIN = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
] as const;

const DEFAULT_TIMEOUT_MS = 45_000;

/**
 * Masks an API key so diagnostic logs never expose secret material.
 * Example: "AIzaSyExampleKey9981" -> "...9981"
 */
export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 4) {
    return '...****';
  }
  return `...${trimmed.slice(-4)}`;
}

/**
 * Resolves the deduplicated list of configured Gemini API keys from
 * GEMINI_API_KEYS (comma-separated) + GEMINI_API_KEY (single key fallback).
 */
export function getConfiguredGeminiKeys(): string[] {
  if (process.env.NODE_ENV !== 'production') {
    dotenv.config({
      path: path.resolve(__dirname, '../../.env'),
      override: true,
    });
  }

  const runtimeKeys = parseGeminiApiKeys(
    process.env.GEMINI_API_KEYS,
    process.env.GEMINI_API_KEY
  );
  if (runtimeKeys.length > 0) {
    return runtimeKeys;
  }

  return env.geminiApiKeys;
}

/**
 * Ensures at least one Gemini API key is configured on the server.
 */
export function assertGeminiConfigured(): string[] {
  const keys = getConfiguredGeminiKeys();
  if (keys.length === 0) {
    throw new ApiError(
      503,
      'Gemini AI service is not configured on the server (missing GEMINI_API_KEY / GEMINI_API_KEYS).'
    );
  }
  return keys;
}

/**
 * Builds a deduplicated model fallback chain starting with the configured
 * preferred model and preserving `gemini-3.8-flash -> gemini-3.5-flash-lite -> gemini-4-hydrogen`
 * for 503 capacity spikes.
 */
export function getCandidateGeminiModels(preferredModel?: string): string[] {
  const configured =
    preferredModel?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    env.GEMINI_MODEL?.trim() ||
    DEFAULT_MODEL_FALLBACK_CHAIN[0];

  return Array.from(new Set([configured, ...DEFAULT_MODEL_FALLBACK_CHAIN]));
}

function getErrorStatusCode(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const record = error as { status?: unknown; code?: unknown; statusCode?: unknown };
  for (const val of [record.status, record.code, record.statusCode]) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
  }
  return null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export function isKeyRotatableError(error: unknown): boolean {
  const status = getErrorStatusCode(error);
  if (status === 429 || status === 403) return true;
  const msg = getErrorMessage(error);
  return /429|resource_exhausted|quota|rate.?limit|403|permission_denied/i.test(
    msg
  );
}

export function isAuthInvalidKeyError(error: unknown): boolean {
  const status = getErrorStatusCode(error);
  if (status === 401) return true;
  const msg = getErrorMessage(error);
  return /api_key_invalid|invalid api key|unauthorized|401/i.test(msg);
}

export function isModelFallbackError(error: unknown): boolean {
  const status = getErrorStatusCode(error);
  if (status === 503 || status === 404 || status === 500) return true;
  const msg = getErrorMessage(error);
  return /not found|404|unsupported model|503|unavailable|overloaded|high demand|500|internal/i.test(
    msg
  );
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  timeoutMessage: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new ApiError(504, timeoutMessage));
    }, ms);

    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

export function mapGeminiClientError(
  error: unknown,
  fallbackMessage = 'Gemini AI service is temporarily unavailable. Please try again.'
): ApiError {
  if (error instanceof ApiError) return error;

  const status = getErrorStatusCode(error);
  const rawMessage = getErrorMessage(error);

  if (
    status === 429 ||
    /429|quota|rate.?limit|resource_exhausted/i.test(rawMessage)
  ) {
    return new ApiError(
      429,
      'Gemini API quota exceeded or rate-limited. Please wait a moment or check your API key quota.'
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    /api_key_invalid|invalid api key|unauthorized|permission_denied|401|403/i.test(
      rawMessage
    )
  ) {
    return new ApiError(
      502,
      'Gemini AI rejected the server API key. Please check GEMINI_API_KEY / GEMINI_API_KEYS on the server.'
    );
  }

  if (status === 404 || /not found|404|unsupported model/i.test(rawMessage)) {
    return new ApiError(
      502,
      'Configured Gemini model is unavailable. Please verify GEMINI_MODEL on the server.'
    );
  }

  return new ApiError(502, fallbackMessage);
}

export interface GeminiExecutionContext {
  apiKeyMask: string;
  keyIndex: number;
  model: string;
}

export interface GeminiExecutionResult<T> {
  result: T;
  modelUsed: string;
  apiKeyMask: string;
  attempts: number;
}

export interface GeminiExecuteOptions {
  preferredModel?: string;
  candidateModels?: string[];
  timeoutMs?: number;
  timeoutMessage?: string;
  errorFallbackMessage?: string;
  logScope?: string;
}

/**
 * Round-robin Gemini API key pool with automatic 429/403 key rotation
 * and 503/404/500 model fallback chain.
 */
export class GeminiKeyPool {
  private nextKeyIndex = 0;
  private readonly clients = new Map<string, GoogleGenAI>();
  private readonly keyProvider: () => string[];

  constructor(keyProvider: () => string[]) {
    this.keyProvider = keyProvider;
  }

  private getClient(apiKey: string): GoogleGenAI {
    let client = this.clients.get(apiKey);
    if (!client) {
      client = new GoogleGenAI({ apiKey });
      this.clients.set(apiKey, client);
    }
    return client;
  }

  /**
   * Advances the round-robin pointer and returns the starting index for this request.
   */
  public pickNextStartIndex(keyCount: number): number {
    if (keyCount <= 1) {
      this.nextKeyIndex = 0;
      return 0;
    }
    const startIndex = this.nextKeyIndex % keyCount;
    this.nextKeyIndex = (startIndex + 1) % keyCount;
    return startIndex;
  }

  public async execute<T>(
    executor: (
      client: GoogleGenAI,
      model: string,
      ctx: GeminiExecutionContext
    ) => Promise<T>,
    options: GeminiExecuteOptions = {}
  ): Promise<GeminiExecutionResult<T>> {
    const keys = this.keyProvider();
    if (keys.length === 0) {
      throw new ApiError(
        503,
        'Gemini AI service is not configured on the server (missing GEMINI_API_KEY / GEMINI_API_KEYS).'
      );
    }

    const models =
      options.candidateModels && options.candidateModels.length > 0
        ? options.candidateModels
        : getCandidateGeminiModels(options.preferredModel);
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const timeoutMessage =
      options.timeoutMessage ??
      'Gemini AI took too long to respond. Please try again.';
    const logScope = options.logScope ?? 'Gemini';

    const startKeyIndex = this.pickNextStartIndex(keys.length);
    let lastError: unknown;
    let attempts = 0;

    for (let keyOffset = 0; keyOffset < keys.length; keyOffset += 1) {
      const keyIndex = (startKeyIndex + keyOffset) % keys.length;
      const apiKey = keys[keyIndex];
      const apiKeyMask = maskApiKey(apiKey);
      const client = this.getClient(apiKey);
      const hasNextKey = keyOffset + 1 < keys.length;

      let rotateToNextKey = false;

      for (let modelIdx = 0; modelIdx < models.length; modelIdx += 1) {
        const model = models[modelIdx];
        const hasNextModel = modelIdx + 1 < models.length;
        attempts += 1;

        try {
          const result = await withTimeout(
            executor(client, model, { apiKeyMask, keyIndex, model }),
            timeoutMs,
            timeoutMessage
          );
          return { result, modelUsed: model, apiKeyMask, attempts };
        } catch (err) {
          lastError = err;

          if (err instanceof ApiError && err.statusCode === 504) {
            throw err;
          }

          if (isKeyRotatableError(err) || isAuthInvalidKeyError(err)) {
            if (hasNextKey) {
              const nextMask = maskApiKey(
                keys[(startKeyIndex + keyOffset + 1) % keys.length]
              );
              const reason = isKeyRotatableError(err) ? '429/403' : '401';
              console.warn(
                `[${logScope}] Key ${apiKeyMask} returned ${reason}; rotating to key ${nextMask}.`
              );
              rotateToNextKey = true;
              break;
            }
            throw mapGeminiClientError(err, options.errorFallbackMessage);
          }

          if (isModelFallbackError(err) && hasNextModel) {
            const nextModel = models[modelIdx + 1];
            console.warn(
              `[${logScope}] Model "${model}" unavailable on key ${apiKeyMask}; falling back to "${nextModel}".`
            );
            continue;
          }

          throw mapGeminiClientError(err, options.errorFallbackMessage);
        }
      }

      if (!rotateToNextKey) {
        break;
      }
    }

    throw mapGeminiClientError(lastError, options.errorFallbackMessage);
  }
}

export const defaultGeminiPool = new GeminiKeyPool(getConfiguredGeminiKeys);

export interface GenerateContentWithFailoverParams {
  contents: GenerateContentParameters['contents'];
  config?: GenerateContentConfig;
  preferredModel?: string;
  timeoutMs?: number;
  timeoutMessage?: string;
  errorFallbackMessage?: string;
  logScope?: string;
}

/**
 * Calls `ai.models.generateContent` through the shared round-robin key pool
 * with automatic 429/403 key rotation and 503/404 model fallback.
 */
export async function generateGeminiContentWithFailover(
  params: GenerateContentWithFailoverParams
): Promise<GeminiExecutionResult<GenerateContentResponse>> {
  return defaultGeminiPool.execute(
    (ai, model) =>
      ai.models.generateContent({
        model,
        contents: params.contents,
        config: params.config,
      }),
    {
      preferredModel: params.preferredModel,
      timeoutMs: params.timeoutMs,
      timeoutMessage: params.timeoutMessage,
      errorFallbackMessage: params.errorFallbackMessage,
      logScope: params.logScope,
    }
  );
}
