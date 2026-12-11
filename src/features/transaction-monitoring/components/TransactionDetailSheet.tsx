"use client";

import Link from "next/link";
import { ArrowUpRight, ShieldAlert } from "lucide-react";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { MonitoredTransaction } from "../types";
import { TransactionStatusBadge } from "./TransactionStatusBadge";

interface TransactionDetailSheetProps {
  transaction: MonitoredTransaction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenCase?: (caseId: string) => void;
}

function formatAmount(amount: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function TransactionDetailSheet({
  transaction,
  open,
  onOpenChange,
  onOpenCase,
}: TransactionDetailSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-lg">
        {transaction ? (
          <div className="space-y-5">
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2 pr-6">
                <SheetTitle>{transaction.id}</SheetTitle>
                <TransactionStatusBadge status={transaction.status} />
                {transaction.isSynthetic ? <SyntheticDataBadge /> : null}
              </div>
              <p className="text-xs text-rp-text-secondary">
                {new Date(transaction.timestamp).toLocaleString()} · Channel:{" "}
                <span className="uppercase">{transaction.channel.replace("_", " ")}</span>
              </p>
            </SheetHeader>

            <div className="grid grid-cols-2 gap-3 rounded-lg border border-rp-border bg-rp-card p-3.5 text-xs">
              <div>
                <p className="text-rp-text-secondary">Amount & Baseline</p>
                <p className="mt-0.5 text-base font-semibold text-rp-text">
                  {formatAmount(transaction.amount, transaction.currency)}
                </p>
                {transaction.baselineAverageAmount ? (
                  <p className="mt-0.5 text-[11px] text-rp-text-secondary">
                    Avg baseline:{" "}
                    {formatAmount(
                      transaction.baselineAverageAmount,
                      transaction.currency,
                    )}{" "}
                    ({(transaction.amount / transaction.baselineAverageAmount).toFixed(1)}x)
                  </p>
                ) : null}
              </div>
              <div>
                <p className="text-rp-text-secondary">Risk Indicator</p>
                <div className="mt-1">
                  <RiskBadge
                    level={transaction.riskLevel}
                    score={transaction.riskScore}
                  />
                </div>
              </div>
              <div>
                <p className="text-rp-text-secondary">Customer</p>
                <p className="mt-0.5 font-medium text-rp-text">
                  {transaction.customerName} ({transaction.customerId})
                </p>
              </div>
              <div>
                <p className="text-rp-text-secondary">Account</p>
                <p className="mt-0.5 font-mono text-rp-text">
                  {transaction.accountId}
                </p>
              </div>
              <div>
                <p className="text-rp-text-secondary">Counterparty</p>
                <p className="mt-0.5 font-medium text-rp-text">
                  {transaction.counterparty}
                </p>
              </div>
              <div>
                <p className="text-rp-text-secondary">Location / Device</p>
                <p className="mt-0.5 text-rp-text">
                  {transaction.location ?? "Unknown"} ·{" "}
                  <span className="font-mono">{transaction.deviceId ?? "N/A"}</span>
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-rp-border bg-rp-card p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-rp-text">
                <div className="flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-rp-primary" />
                  <span>Explainable Risk Summary</span>
                </div>
                {transaction.modelVersion ? (
                  <Badge variant="neutral">
                    v{transaction.modelVersion}
                    {transaction.evaluationDurationMs
                      ? ` · ${transaction.evaluationDurationMs}ms`
                      : ""}
                  </Badge>
                ) : null}
              </div>
              <p className="text-xs leading-relaxed text-rp-text-secondary">
                {transaction.explanationSummary}
              </p>
              {transaction.recommendedAction ? (
                <div className="rounded border border-rp-primary/30 bg-rp-primary/10 px-2.5 py-2 text-[11px] text-rp-text">
                  <span className="font-semibold text-rp-primary">
                    Recommended Action:{" "}
                  </span>
                  {transaction.recommendedAction}
                </div>
              ) : null}
              <p className="text-[11px] text-rp-text-secondary/80">
                Signals are decision-support indicators only and require investigator
                verification before any account action.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-rp-text-secondary">
                Detected Signals & Rule Evidence ({transaction.indicators.length})
              </h3>
              {transaction.indicators.length === 0 ? (
                <p className="text-xs text-rp-text-secondary">
                  No elevated risk signals recorded for this transaction.
                </p>
              ) : (
                <div className="space-y-2">
                  {transaction.indicators.map((ind) => (
                    <div
                      key={ind.id}
                      className="space-y-1.5 rounded-lg border border-rp-border bg-rp-card p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-rp-text">
                          {ind.ruleTriggered ?? ind.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="neutral" className="uppercase">
                            {ind.category}
                          </Badge>
                          {ind.weight !== undefined ? (
                            <Badge variant="info">+{Math.round(ind.weight)} pts</Badge>
                          ) : null}
                        </div>
                      </div>
                      <p className="text-rp-text-secondary">{ind.description}</p>
                      {ind.evidence && Object.keys(ind.evidence).length > 0 ? (
                        <div className="rounded bg-rp-sidebar/70 px-2.5 py-1.5 font-mono text-[11px] text-rp-text-secondary">
                          {Object.entries(ind.evidence)
                            .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
                            .join(" | ")}
                        </div>
                      ) : null}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-rp-text-muted">
                        <span>
                          Signal: {ind.label}
                        </span>
                        {ind.timestamp ? (
                          <span>{new Date(ind.timestamp).toLocaleString()}</span>
                        ) : null}
                      </div>
                      {ind.recommendedAction ? (
                        <p className="text-[11px] text-rp-warning">
                          Next step: {ind.recommendedAction}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-rp-border pt-4">
              <Button asChild variant="outline" size="sm">
                <Link href={`/customers/${encodeURIComponent(transaction.customerId)}`}>
                  <span>View Customer Profile</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
              {transaction.linkedCaseId && onOpenCase ? (
                <Button
                  size="sm"
                  onClick={() => {
                    onOpenCase(transaction.linkedCaseId!);
                    onOpenChange(false);
                  }}
                >
                  Open Case {transaction.linkedCaseId}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
