import crypto from 'crypto';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, type Content, type Part } from '@google/genai';
import { Role } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';
import {
  COPILOT_FUNCTION_DECLARATIONS,
  executeCopilotTool,
  type CopilotReference,
} from './copilotTools.service';

export interface CopilotQueryRequest {
  message: string;
  conversationId?: string;
}

export interface CopilotQueryResult {
  conversationId: string;
  answer: string;
  findings: string[];
  references: CopilotReference[];
  toolsUsed: string[];
  createdAt: string;
}

interface StoredTurn {
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

interface ConversationSession {
  userId: string;
  conversationId: string;
  turns: StoredTurn[];
  lastAccessedAt: number;
}

const NO_RECORDS_VERBATIM =
  "I couldn't find supporting records for this question in RiskPulse.";
const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_STORED_TURNS = 12;
const MAX_TOOL_ITERATIONS = 6;
const GEMINI_TIMEOUT_MS = 45_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;

const sessions = new Map<string, ConversationSession>();
const rateLimitBuckets = new Map<string, number[]>();

const SYSTEM_INSTRUCTION = `You are RiskPulse Gemini AI Assistant, an evidence-grounded financial fraud investigation assistant for bank fraud analysts and investigators.

STRICT RULES:
1. ALWAYS retrieve fresh evidence from the PostgreSQL database using your read-only tools before answering any question about customers, transactions, alerts, devices, behaviour, connected accounts, or investigation cases — even on follow-up questions.
2. NEVER invent, guess, or fabricate customer names, IDs, transaction amounts, timestamps, devices, risk scores, alerts, or investigation findings. Only state facts directly present in the tool outputs.
3. If the tools return no matching records for what the user asked about, respond verbatim with exactly:
   ${NO_RECORDS_VERBATIM}
4. Clearly separate observed database facts from your analytical interpretation or suggested next investigative steps.
5. Treat risk scores, shared devices, shared IPs, and shared beneficiaries strictly as investigative risk indicators — NEVER declare an account or customer definitively fraudulent on their own.
6. You are strictly read-only. Never claim to have modified accounts, resolved alerts, or closed cases.
7. Keep responses concise, plain-English, and investigator-friendly. Avoid raw internal rule codes (like TX_NEW_BENEFICIARY_RAPID_TRANSFER); describe the underlying behaviour clearly instead.
8. Format your response cleanly:
   - Start with a concise direct answer paragraph (2-4 sentences).
   - Follow with a short section titled "Important Findings:" containing 2 to 5 concise bullet points starting with "- ".`;

function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [key, session] of sessions.entries()) {
    if (now - session.lastAccessedAt > SESSION_TTL_MS) {
      sessions.delete(key);
    }
  }
}

function enforceRateLimit(userId: string): void {
  const now = Date.now();
  const timestamps = (rateLimitBuckets.get(userId) ?? []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    throw new ApiError(
      429,
      'Too many Copilot requests. Please wait a moment before asking another question.'
    );
  }
  timestamps.push(now);
  rateLimitBuckets.set(userId, timestamps);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new ApiError(504, 'Gemini AI took too long to respond. Please try again.'));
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

function parseAnswerAndFindings(rawText: string): {
  answer: string;
  findings: string[];
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { answer: NO_RECORDS_VERBATIM, findings: [] };
  }

  if (trimmed === NO_RECORDS_VERBATIM) {
    return { answer: NO_RECORDS_VERBATIM, findings: [] };
  }

  const lines = trimmed.split(/\r?\n/);
  const answerLines: string[] = [];
  const findings: string[] = [];
  let inFindingsSection = false;

  for (const line of lines) {
    const clean = line.trim();
    if (!clean) {
      if (!inFindingsSection && answerLines.length > 0) {
        answerLines.push('');
      }
      continue;
    }

    if (/^(?:#{1,4}\s*|\*\*)?important findings:?(\*\*)?$/i.test(clean)) {
      inFindingsSection = true;
      continue;
    }

    if (/^[-•*]\s+/.test(clean)) {
      const bullet = clean.replace(/^[-•*]\s+/, '').replace(/\*\*/g, '').trim();
      if (bullet) {
        findings.push(bullet);
      }
      continue;
    }

    if (inFindingsSection) {
      findings.push(clean.replace(/\*\*/g, ''));
    } else {
      answerLines.push(clean.replace(/\*\*/g, ''));
    }
  }

  const answer = answerLines.join('\n').trim() || trimmed.replace(/\*\*/g, '');
  return {
    answer,
    findings: findings.slice(0, 6),
  };
}

export function clearCopilotConversation(
  userId: string,
  conversationId?: string
): void {
  if (conversationId) {
    sessions.delete(`${userId}:${conversationId}`);
    return;
  }

  for (const key of sessions.keys()) {
    if (key.startsWith(`${userId}:`)) {
      sessions.delete(key);
    }
  }
}

export async function runGeminiCopilotQuery(
  input: CopilotQueryRequest,
  actorUser: { id: string; role: Role },
  ipAddress?: string
): Promise<CopilotQueryResult> {
  if (process.env.NODE_ENV !== 'production') {
    dotenv.config({
      path: path.resolve(__dirname, '../../.env'),
      override: true,
    });
  }

  const apiKey = (
    process.env.GEMINI_API_KEY?.trim() ||
    env.GEMINI_API_KEY?.trim() ||
    ''
  );
  if (!apiKey) {
    throw new ApiError(
      503,
      'Gemini AI service is not configured on the server (missing GEMINI_API_KEY).'
    );
  }

  enforceRateLimit(actorUser.id);
  cleanupExpiredSessions();

  const conversationId =
    input.conversationId?.trim() || `conv-${crypto.randomUUID()}`;
  const sessionKey = `${actorUser.id}:${conversationId}`;
  const existingSession = sessions.get(sessionKey);

  const historyContents: Content[] = (existingSession?.turns ?? [])
    .slice(-MAX_STORED_TURNS)
    .map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    }));

  const contents: Content[] = [
    ...historyContents,
    { role: 'user', parts: [{ text: input.message }] },
  ];

  const ai = new GoogleGenAI({ apiKey });
  const DEFAULT_MODEL = 'gemini-2.5-flash';
  const configuredModel =
    process.env.GEMINI_MODEL?.trim() ||
    env.GEMINI_MODEL?.trim() ||
    DEFAULT_MODEL;
  const candidateModels = Array.from(
    new Set([
      configuredModel,
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-4-hydrogen',
    ])
  );
  let activeModelIndex = 0;
  let activeModel = candidateModels[0];
  const toolsUsed = new Set<string>();
  const referencesMap = new Map<string, CopilotReference>();
  let totalToolCalls = 0;
  let anyRecordFound = false;

  let finalText = '';

  const callGenerateContent = async () => {
    let lastErr: unknown;
    for (let idx = activeModelIndex; idx < candidateModels.length; idx += 1) {
      const candidate = candidateModels[idx];
      try {
        const res = await withTimeout(
          ai.models.generateContent({
            model: candidate,
            contents,
            config: {
              systemInstruction: SYSTEM_INSTRUCTION,
              temperature: 0.2,
              tools: [{ functionDeclarations: COPILOT_FUNCTION_DECLARATIONS }],
            },
          }),
          GEMINI_TIMEOUT_MS
        );
        activeModelIndex = idx;
        activeModel = candidate;
        return res;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isRetriableModelIssue =
          /not found|404|unsupported model|503|unavailable|overloaded|high demand|500|internal/i.test(
            msg
          );
        if (isRetriableModelIssue && idx + 1 < candidateModels.length) {
          console.warn(
            `[Copilot] Model "${candidate}" unavailable (${msg.slice(0, 140)}); trying "${candidateModels[idx + 1]}".`
          );
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  };

  try {
    for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration += 1) {
      const response = await callGenerateContent();

      const functionCalls = response.functionCalls;
      if (!functionCalls || functionCalls.length === 0) {
        finalText = response.text?.trim() ?? '';
        break;
      }

      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) {
        contents.push(modelContent);
      } else {
        contents.push({
          role: 'model',
          parts: functionCalls.map((call) => ({ functionCall: call })),
        });
      }

      const responseParts: Part[] = [];
      for (const call of functionCalls) {
        const toolName = call.name ?? 'unknown_tool';
        totalToolCalls += 1;
        toolsUsed.add(toolName);

        let toolResult: Record<string, unknown>;
        try {
          const outcome = await executeCopilotTool(
            toolName,
            (call.args as Record<string, unknown> | undefined) ?? {},
            actorUser.role
          );
          if (outcome.foundRecords) {
            anyRecordFound = true;
          }
          for (const ref of outcome.references) {
            referencesMap.set(`${ref.entityType}:${ref.id}`, ref);
          }
          toolResult = outcome.output;
        } catch (toolError) {
          toolResult = {
            error:
              toolError instanceof Error
                ? toolError.message
                : 'Tool execution failed.',
          };
        }

        responseParts.push({
          functionResponse: {
            id: call.id,
            name: toolName,
            response: { output: toolResult },
          },
        });
      }

      contents.push({
        role: 'user',
        parts: responseParts,
      });
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    const rawMessage =
      error instanceof Error ? error.message : 'Unexpected Gemini AI error';
    const isAuthError =
      /api key|api_key_invalid|unauthorized|permission_denied|401|403/i.test(
        rawMessage
      );
    const isQuotaError = /quota|rate limit|resource_exhausted|429/i.test(
      rawMessage
    );
    const isModelError = /not found|404|unsupported model/i.test(rawMessage);

    if (isAuthError) {
      throw new ApiError(
        502,
        'Gemini AI rejected the server API key. Please check GEMINI_API_KEY on the server.'
      );
    }
    if (isQuotaError) {
      throw new ApiError(
        429,
        'Gemini API quota exceeded or rate-limited. Please wait a moment or check your API key quota.'
      );
    }
    if (isModelError) {
      throw new ApiError(
        502,
        `Configured Gemini model "${activeModel}" is unavailable. Please verify GEMINI_MODEL on the server.`
      );
    }

    throw new ApiError(
      502,
      'Gemini AI service is temporarily unavailable. Please try again.'
    );
  }

  // Enforce strict verbatim no-records response when tools were queried and nothing matched
  const noSupportingData = totalToolCalls > 0 && !anyRecordFound;
  const parsed = noSupportingData
    ? { answer: NO_RECORDS_VERBATIM, findings: [] }
    : parseAnswerAndFindings(finalText);

  const references = noSupportingData
    ? []
    : Array.from(referencesMap.values()).slice(0, 8);

  const now = Date.now();
  const nextTurns: StoredTurn[] = [
    ...(existingSession?.turns ?? []),
    { role: 'user' as const, text: input.message, timestamp: now },
    { role: 'model' as const, text: parsed.answer, timestamp: now },
  ].slice(-MAX_STORED_TURNS);

  sessions.set(sessionKey, {
    userId: actorUser.id,
    conversationId,
    turns: nextTurns,
    lastAccessedAt: now,
  });

  await prisma.auditLog
    .create({
      data: {
        userId: actorUser.id,
        action: 'COPILOT_QUERY_EXECUTED',
        entityType: 'CopilotConversation',
        entityId: conversationId,
        details: {
          toolsUsed: Array.from(toolsUsed),
          referenceCount: references.length,
          foundRecords: anyRecordFound,
        },
        ipAddress: ipAddress ?? null,
      },
    })
    .catch(() => {
      // Do not fail a valid response if audit logging transiently fails
    });

  return {
    conversationId,
    answer: parsed.answer,
    findings: parsed.findings,
    references,
    toolsUsed: Array.from(toolsUsed),
    createdAt: new Date(now).toISOString(),
  };
}
