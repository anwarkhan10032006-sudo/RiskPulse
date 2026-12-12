import crypto from 'crypto';
import { type Content, type Part } from '@google/genai';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';
import {
  assertGeminiConfigured,
  generateGeminiContentWithFailover,
  mapGeminiClientError,
} from '../utils/geminiClient';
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
  assertGeminiConfigured();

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

  let activeModel: string | undefined;
  const toolsUsed = new Set<string>();
  const referencesMap = new Map<string, CopilotReference>();
  let totalToolCalls = 0;
  let anyRecordFound = false;

  let finalText = '';

  const callGenerateContent = async () => {
    const { result, modelUsed } = await generateGeminiContentWithFailover({
      contents,
      preferredModel: activeModel,
      timeoutMs: GEMINI_TIMEOUT_MS,
      timeoutMessage: 'Gemini AI took too long to respond. Please try again.',
      errorFallbackMessage:
        'Gemini AI service is temporarily unavailable. Please try again.',
      logScope: 'Copilot',
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.2,
        tools: [{ functionDeclarations: COPILOT_FUNCTION_DECLARATIONS }],
      },
    });
    activeModel = modelUsed;
    return result;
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
    throw mapGeminiClientError(
      error,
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
