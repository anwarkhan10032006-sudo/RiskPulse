"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/features/auth";
import { resolveEffectiveTheme } from "@/features/settings/preferences";
import {
  clearCopilotSession,
  sendCopilotMessage,
  type CopilotRecordReference,
} from "./copilotApi";

export interface InvestigationCopilotViewProps {
  initialCustomerId?: string;
  initialInvestigationId?: string;
}

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  findings?: string[];
  references?: CopilotRecordReference[];
  createdAt: string;
}

const STARTER_PROMPTS = [
  "Explain a customer's risk.",
  "Analyse suspicious transactions.",
  "Find connected accounts.",
  "Summarise an investigation case.",
] as const;

const MAX_MESSAGE_LENGTH = 1500;

export function InvestigationCopilotView({
  initialCustomerId,
  initialInvestigationId,
}: InvestigationCopilotViewProps) {
  const { appPrefs } = useAuth();
  const effectiveTheme = resolveEffectiveTheme(appPrefs.theme);

  const [conversationId, setConversationId] = React.useState<
    string | undefined
  >(undefined);
  const [messages, setMessages] = React.useState<ChatEntry[]>([]);
  const [inputValue, setInputValue] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [errorState, setErrorState] = React.useState<{
    message: string;
    lastPrompt: string;
  } | null>(null);

  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = React.useRef<HTMLDivElement | null>(null);
  const seqRef = React.useRef(0);

  // Auto-resize textarea cleanly
  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [inputValue]);

  // Keep latest message in view
  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const submitQuestion = React.useCallback(
    async (rawText: string, isRetry = false) => {
      const trimmed = rawText.trim();
      if (!trimmed || loading) return;

      // If opened from a customer/case deep link and first question is generic, pass context naturally
      let messageToSend = trimmed;
      if (
        messages.length === 0 &&
        (initialCustomerId || initialInvestigationId) &&
        !trimmed.includes(initialCustomerId ?? "\0") &&
        !trimmed.includes(initialInvestigationId ?? "\0")
      ) {
        const ctxParts = [
          initialCustomerId ? `customer ${initialCustomerId}` : null,
          initialInvestigationId ? `case ${initialInvestigationId}` : null,
        ].filter(Boolean);
        if (ctxParts.length > 0) {
          messageToSend = `${trimmed} (Context: ${ctxParts.join(", ")})`;
        }
      }

      if (!isRetry) {
        seqRef.current += 1;
        const userEntry: ChatEntry = {
          id: `user-${seqRef.current}`,
          role: "user",
          content: trimmed,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, userEntry]);
      }
      setInputValue("");
      setLoading(true);
      setErrorState(null);

      try {
        const res = await sendCopilotMessage(messageToSend, conversationId);
        setConversationId(res.conversationId);

        seqRef.current += 1;
        const assistantEntry: ChatEntry = {
          id: `assistant-${seqRef.current}`,
          role: "assistant",
          content: res.answer,
          findings: res.findings,
          references: res.references,
          createdAt: res.createdAt,
        };
        setMessages((prev) => [...prev, assistantEntry]);
      } catch (err) {
        setErrorState({
          message:
            err instanceof Error
              ? err.message
              : "Unable to get a response from Gemini AI Assistant. Please try again.",
          lastPrompt: trimmed,
        });
      } finally {
        setLoading(false);
      }
    },
    [
      loading,
      conversationId,
      messages.length,
      initialCustomerId,
      initialInvestigationId,
    ],
  );

  const handleClearConversation = async () => {
    const activeId = conversationId;
    setMessages([]);
    setConversationId(undefined);
    setErrorState(null);
    setInputValue("");
    if (activeId) {
      await clearCopilotSession(activeId).catch(() => {});
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitQuestion(inputValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submitQuestion(inputValue);
    }
  };

  return (
    <div
      data-ci-theme={effectiveTheme}
      className={`${effectiveTheme === "dark" ? "dark" : ""} -m-4 min-h-[calc(100vh-4rem)] p-4 transition-colors sm:-m-6 sm:p-6`}
      style={{
        backgroundColor: "var(--ci-bg)",
        color: "var(--ci-text)",
      }}
    >
      <div className="mx-auto flex max-w-4xl flex-col space-y-5">
        {/* Clean Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ color: "var(--ci-text)" }}
            >
              Gemini AI Assistant
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Ask a question to analyse RiskPulse customers, transactions,
              connections, and cases.
            </p>
          </div>

          {messages.length > 0 ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleClearConversation()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Conversation</span>
            </button>
          ) : null}
        </div>

        {/* Element 2 — Suggested Questions (Exactly Four Starter Prompts) */}
        <div className="grid gap-2 sm:grid-cols-2">
          {STARTER_PROMPTS.map((starter) => (
            <button
              key={starter}
              type="button"
              disabled={loading}
              onClick={() => void submitQuestion(starter)}
              className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors hover:opacity-90 disabled:opacity-50 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              <Sparkles
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--ci-accent)" }}
              />
              <span>{starter}</span>
            </button>
          ))}
        </div>

        {/* Element 3 — Conversation Thread & Evidence-Based AI Responses */}
        {messages.length > 0 || loading || errorState ? (
          <div
            className="space-y-4 rounded-xl border p-4 sm:p-5"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
            }}
          >
            {messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex justify-end">
                  <div
                    className="max-w-[85%] rounded-2xl rounded-br-sm px-4 py-2.5 text-xs leading-relaxed text-white sm:text-sm"
                    style={{ backgroundColor: "var(--ci-accent)" }}
                  >
                    {msg.content}
                  </div>
                </div>
              ) : (
                <div
                  key={msg.id}
                  className="space-y-3 rounded-xl border p-4"
                  style={{
                    backgroundColor: "var(--ci-subtle)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <p
                    className="whitespace-pre-line text-xs leading-relaxed sm:text-sm"
                    style={{ color: "var(--ci-text)" }}
                  >
                    {msg.content}
                  </p>

                  {msg.findings && msg.findings.length > 0 ? (
                    <div className="space-y-1.5">
                      <p
                        className="text-[11px] font-semibold uppercase tracking-wide"
                        style={{ color: "var(--ci-text-secondary)" }}
                      >
                        Important Findings
                      </p>
                      <ul className="space-y-1.5">
                        {msg.findings.map((finding, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs leading-relaxed"
                            style={{ color: "var(--ci-text)" }}
                          >
                            <span
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: "var(--ci-accent)" }}
                            />
                            <span>{finding}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {msg.references && msg.references.length > 0 ? (
                    <div
                      className="space-y-1.5 border-t pt-3"
                      style={{ borderColor: "var(--ci-border)" }}
                    >
                      <p
                        className="text-[11px] font-semibold uppercase tracking-wide"
                        style={{ color: "var(--ci-text-secondary)" }}
                      >
                        Supporting Records
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {msg.references.map((ref) => (
                          <Link
                            key={`${ref.entityType}-${ref.id}`}
                            href={ref.href}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-opacity hover:opacity-85"
                            style={{
                              backgroundColor: "var(--ci-card)",
                              borderColor: "var(--ci-border)",
                              color: "var(--ci-accent)",
                            }}
                          >
                            <span>{ref.displayId}</span>
                            <span
                              className="font-normal"
                              style={{ color: "var(--ci-text)" }}
                            >
                              · {ref.label}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </Link>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ),
            )}

            {loading ? (
              <div
                className="flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs"
                style={{
                  backgroundColor: "var(--ci-subtle)",
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text-secondary)",
                }}
              >
                <Loader2
                  className="h-4 w-4 animate-spin"
                  style={{ color: "var(--ci-accent)" }}
                />
                <span>Analysing RiskPulse records…</span>
              </div>
            ) : null}

            {errorState ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/50 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorState.message}</span>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void submitQuestion(errorState.lastPrompt, true)}
                  className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              </div>
            ) : null}

            <div ref={bottomRef} />
          </div>
        ) : null}

        {/* Element 1 — Ask a Question Chat Input */}
        <form
          onSubmit={handleFormSubmit}
          className="rounded-xl border p-3"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="flex items-end gap-2.5">
            <textarea
              ref={textareaRef}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              placeholder="Ask about a customer, suspicious transaction, connected accounts, or case…"
              aria-label="Ask Gemini AI Assistant"
              className="max-h-36 min-h-[40px] flex-1 resize-none rounded-lg border px-3 py-2 text-xs leading-relaxed focus:outline-none disabled:opacity-60 sm:text-sm"
              style={{
                backgroundColor: "var(--ci-bg)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            />

            <button
              type="submit"
              disabled={loading || !inputValue.trim()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45 cursor-pointer"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>Send</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
