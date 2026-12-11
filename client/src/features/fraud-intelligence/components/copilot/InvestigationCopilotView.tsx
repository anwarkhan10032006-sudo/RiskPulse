"use client";

import * as React from "react";
import { Bot, CheckCircle2, FileWarning, Info, Search, Send, Sparkles } from "lucide-react";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { queryInvestigationCopilot } from "../../services/investigationApi";
import type { CopilotMessage, CopilotQueryPayload } from "../../types";

interface InvestigationCopilotViewProps {
  initialCustomerId?: string;
  initialInvestigationId?: string;
  contextSnapshot?: CopilotQueryPayload["contextSnapshot"];
}

const QUICK_PROMPTS = [
  "Explain why this customer is classified as high risk",
  "Summarize why the latest suspicious transaction was flagged",
  "Summarize related accounts and devices linked to this subject",
  "Summarize investigator notes and missing case evidence",
  "Generate an evidence-grounded case investigation report",
];

export function InvestigationCopilotView({
  initialCustomerId,
  initialInvestigationId,
  contextSnapshot,
}: InvestigationCopilotViewProps) {
  const [caseTarget, setCaseTarget] = React.useState(initialInvestigationId ?? "");
  const [customerTarget, setCustomerTarget] = React.useState(initialCustomerId ?? "");
  const [prompt, setPrompt] = React.useState("");
  const [messages, setMessages] = React.useState<CopilotMessage[]>([]);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const msgSeqRef = React.useRef(0);

  const sendPrompt = React.useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || loading) return;

      msgSeqRef.current += 1;
      const userMsg: CopilotMessage = {
        id: `USER-${msgSeqRef.current}`,
        role: "investigator",
        content: trimmed,
        timestamp: new Date().toISOString(),
        isAdvisory: true,
      };

      setMessages((prev) => [...prev, userMsg]);
      setPrompt("");
      setLoading(true);
      setError(null);

      try {
        const res = await queryInvestigationCopilot({
          caseId: caseTarget.trim() || undefined,
          customerId: customerTarget.trim() || undefined,
          prompt: trimmed,
          contextSnapshot,
        });
        setMessages((prev) => [...prev, res.reply]);
        setIsSynthetic(res.isSynthetic);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Investigation Copilot is currently unavailable.",
        );
      } finally {
        setLoading(false);
      }
    },
    [loading, caseTarget, customerTarget, contextSnapshot],
  );

  return (
    <div className="space-y-5">
      {/* Grounded Scope Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rp-border bg-rp-card p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-48">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-rp-text-muted" />
            <Input
              value={caseTarget}
              onChange={(e) => setCaseTarget(e.target.value)}
              placeholder="Case # (e.g. CASE-2026-9001)"
              className="pl-8 text-xs"
            />
          </div>
          <Input
            value={customerTarget}
            onChange={(e) => setCustomerTarget(e.target.value)}
            placeholder="Customer ID (e.g. DEMO-CUST-006)"
            className="w-52 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSynthetic ? (
            <SyntheticDataBadge label="Offline Fallback Synthesis" />
          ) : (
            <Badge variant="info">
              Database-Grounded Assistant (Deterministic)
            </Badge>
          )}
        </div>
      </div>

      {/* Transparency Notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
        <span>
          Copilot responses are <strong className="text-rp-text">strictly advisory</strong>{" "}
          and grounded in live PostgreSQL records. Unless an external LLM key is
          configured on the server, RiskPulse runs its{" "}
          <strong className="text-rp-text">Deterministic Grounded Assistant</strong> — never
          fabricating customers, transactions, amounts, or credentials.
        </span>
      </div>

      <Card>
        <CardHeader className="border-b border-rp-border pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Bot className="h-4 w-4 text-rp-primary" />
            <span>Investigation Copilot</span>
          </CardTitle>
          <CardDescription>
            Ask natural-language questions about flagged transactions, high-risk
            customers, linked devices, or case notes.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          {/* Quick Investigation Actions matching Reference Image 3 */}
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((q) => (
              <Button
                key={q}
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[11px]"
                disabled={loading}
                onClick={() => void sendPrompt(q)}
              >
                <Sparkles className="h-3 w-3 text-rp-primary" />
                <span>{q}</span>
              </Button>
            ))}
          </div>

          <div className="min-h-[260px] max-h-[500px] space-y-3 overflow-y-auto rounded-lg border border-rp-border bg-rp-sidebar/50 p-3.5">
            {messages.length === 0 ? (
              <p className="py-12 text-center text-xs text-rp-text-secondary">
                Select a quick investigation prompt or ask a question below to
                inspect live PostgreSQL evidence with cited record IDs.
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === "investigator"
                      ? "ml-auto max-w-[85%] rounded-lg border border-rp-primary/40 bg-rp-primary/15 p-3 text-xs text-rp-text"
                      : "mr-auto max-w-[95%] space-y-2.5 rounded-lg border border-rp-border bg-rp-card p-3.5 text-xs text-rp-text"
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-rp-text-secondary">
                    <span className="font-semibold uppercase">
                      {msg.role === "investigator"
                        ? "Investigator Query"
                        : msg.engineLabel ?? "Grounded Assistant"}
                    </span>
                    <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                  </div>

                  <p className="font-medium leading-relaxed">{msg.content}</p>

                  {msg.facts && msg.facts.length > 0 ? (
                    <div className="rounded-md border border-rp-border bg-rp-sidebar/60 p-2.5">
                      <p className="flex items-center gap-1.5 font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Confirmed Database Facts</span>
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-rp-text-secondary">
                        {msg.facts.map((fact, idx) => (
                          <li key={idx}>{fact}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {msg.inferences && msg.inferences.length > 0 ? (
                    <div className="rounded-md border border-rp-border bg-rp-sidebar/60 p-2.5">
                      <p className="font-semibold text-amber-300">
                        Suspicious Signals &amp; Inferences (Not Standalone Proof)
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-rp-text-secondary">
                        {msg.inferences.map((inf, idx) => (
                          <li key={idx}>{inf}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {msg.missingEvidence && msg.missingEvidence.length > 0 ? (
                    <div className="rounded-md border border-rp-border bg-rp-sidebar/60 p-2.5">
                      <p className="flex items-center gap-1.5 font-semibold text-rp-text-secondary">
                        <FileWarning className="h-3.5 w-3.5 text-rp-warning" />
                        <span>Evidence Gaps / Missing Records</span>
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-rp-text-secondary">
                        {msg.missingEvidence.map((gap, idx) => (
                          <li key={idx}>{gap}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {msg.recommendations && msg.recommendations.length > 0 ? (
                    <div className="rounded-md border border-rp-primary/30 bg-rp-primary/10 p-2.5">
                      <p className="font-semibold text-rp-primary">
                        Recommended Investigation Next Steps
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-rp-text-secondary">
                        {msg.recommendations.map((rec, idx) => (
                          <li key={idx}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {msg.citedIds && msg.citedIds.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px]">
                      <span className="text-rp-text-muted">Cited Evidence IDs:</span>
                      {msg.citedIds.map((id) => (
                        <Badge key={id} variant="neutral" className="font-mono text-[10px]">
                          {id}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>

          {error ? (
            <p className="text-xs text-rp-critical" role="alert">
              {error}
            </p>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(prompt);
            }}
            className="flex gap-2"
          >
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask about flagged transactions, linked accounts, investigator notes, or missing evidence..."
              aria-label="Ask AI investigation copilot"
              disabled={loading}
            />
            <Button type="submit" size="sm" disabled={loading || !prompt.trim()}>
              <Send className="h-3.5 w-3.5" />
              <span>{loading ? "Analyzing..." : "Ask"}</span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
