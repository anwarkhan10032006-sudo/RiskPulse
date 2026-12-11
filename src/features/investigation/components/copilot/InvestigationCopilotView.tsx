"use client";

import * as React from "react";
import { Bot, Info, Send } from "lucide-react";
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
  "Summarize the available evidence for this investigation",
  "Why do the linked accounts or transactions appear suspicious?",
  "What evidence is missing before a decision?",
  "Suggest next verification steps",
];

export function InvestigationCopilotView({
  initialCustomerId,
  initialInvestigationId,
  contextSnapshot,
}: InvestigationCopilotViewProps) {
  const [prompt, setPrompt] = React.useState("");
  const [messages, setMessages] = React.useState<CopilotMessage[]>([]);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const msgSeqRef = React.useRef(0);

  const sendPrompt = React.useCallback(async (text: string) => {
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
        caseId: initialInvestigationId,
        customerId: initialCustomerId,
        prompt: trimmed,
        contextSnapshot,
      });
      setMessages((prev) => [...prev, res.reply]);
      setIsSynthetic(res.isSynthetic);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "AI Investigation Copilot is currently unavailable.",
      );
    } finally {
      setLoading(false);
    }
  }, [loading, initialInvestigationId, initialCustomerId, contextSnapshot]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isSynthetic ? <SyntheticDataBadge label="Local Evidence Synthesis" /> : null}
          {initialInvestigationId ? (
            <Badge variant="info">Case: {initialInvestigationId}</Badge>
          ) : null}
          {initialCustomerId ? (
            <Badge variant="neutral">Customer: {initialCustomerId}</Badge>
          ) : null}
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
        <span>
          Copilot responses are <strong className="text-rp-text">strictly advisory</strong>{" "}
          and grounded in loaded records. Facts, inferences, and recommended
          next steps are separated. Never use AI output alone to block accounts
          or declare guilt.
        </span>
      </div>

      <Card>
        <CardHeader className="border-b border-rp-border pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Bot className="h-4 w-4 text-rp-primary" />
            <span>AI Investigation Copilot</span>
          </CardTitle>
          <CardDescription>
            Ask questions about active evidence, missing signals, or suggested
            next checks.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((qp) => (
              <Button
                key={qp}
                type="button"
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={() => void sendPrompt(qp)}
                className="text-xs"
              >
                {qp}
              </Button>
            ))}
          </div>

          {error ? (
            <div className="rounded-md border border-rp-critical/40 bg-rp-critical/10 px-3 py-2 text-xs text-rp-critical">
              {error}
            </div>
          ) : null}

          <div className="max-h-96 space-y-3 overflow-y-auto rounded-lg border border-rp-border bg-rp-sidebar/40 p-3.5">
            {messages.length === 0 ? (
              <p className="py-6 text-center text-xs text-rp-text-secondary">
                Select a quick prompt above or ask a question about the current
                investigation.
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === "investigator"
                      ? "ml-auto max-w-2xl rounded-lg border border-rp-primary/40 bg-rp-primary/15 p-3 text-xs"
                      : "mr-auto max-w-2xl space-y-2 rounded-lg border border-rp-border bg-rp-card p-3.5 text-xs"
                  }
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-rp-text-secondary">
                    <span className="font-semibold text-rp-text">
                      {msg.role === "investigator" ? "Investigator" : "RiskPulse Copilot"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {msg.mode ? (
                        <Badge variant="neutral">{msg.mode}</Badge>
                      ) : null}
                      <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </div>
                  <p className="text-rp-text">{msg.content}</p>

                  {msg.facts && msg.facts.length > 0 ? (
                    <div className="space-y-1 border-t border-rp-border pt-2">
                      <p className="text-[11px] font-semibold uppercase text-rp-text-secondary">
                        Observed Facts
                      </p>
                      <ul className="list-disc space-y-0.5 pl-4 text-rp-text-secondary">
                        {msg.facts.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {msg.inferences && msg.inferences.length > 0 ? (
                    <div className="space-y-1 border-t border-rp-border pt-2">
                      <p className="text-[11px] font-semibold uppercase text-rp-warning">
                        Inferences
                      </p>
                      <ul className="list-disc space-y-0.5 pl-4 text-rp-text-secondary">
                        {msg.inferences.map((inf, i) => (
                          <li key={i}>{inf}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {msg.recommendations && msg.recommendations.length > 0 ? (
                    <div className="space-y-1 border-t border-rp-border pt-2">
                      <p className="text-[11px] font-semibold uppercase text-rp-primary">
                        Recommended Next Steps
                      </p>
                      <ul className="list-disc space-y-0.5 pl-4 text-rp-text-secondary">
                        {msg.recommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {msg.citedIds && msg.citedIds.length > 0 ? (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {msg.citedIds.map((id) => (
                        <Badge key={id} variant="info" className="font-mono">
                          Ref: {id}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>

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
              placeholder="Ask about evidence, linked accounts, timeline, or next steps..."
              aria-label="Ask AI Investigation Copilot"
              disabled={loading}
            />
            <Button type="submit" size="sm" disabled={loading || !prompt.trim()}>
              <Send className="h-3.5 w-3.5" />
              <span>Ask</span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
