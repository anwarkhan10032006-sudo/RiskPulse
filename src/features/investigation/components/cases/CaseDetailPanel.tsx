"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  FileText,
  History,
  MessageSquarePlus,
  ShieldCheck,
} from "lucide-react";
import { RiskBadge } from "@/components/shared/RiskBadge";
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
import { useAuth } from "@/contexts/AuthContext";
import type { CaseWorkflowStatus, InvestigationCase } from "../../types";
import { IndicatorList } from "../shared/IndicatorList";
import { CaseStatusBadge } from "./CaseStatusBadge";

interface CaseDetailPanelProps {
  caseItem: InvestigationCase | null;
  actionLoading: boolean;
  actionMessage: { type: "success" | "error"; text: string } | null;
  onUpdateStatus: (caseId: string, status: CaseWorkflowStatus) => Promise<void>;
  onAddNote: (caseId: string, content: string, author: string) => Promise<void>;
  onOpenTransaction?: (transactionId: string) => void;
}

const WORKFLOW_STATUSES: Array<{ value: CaseWorkflowStatus; label: string }> = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "escalated", label: "Escalated" },
  { value: "closed_cleared", label: "Closed (Cleared)" },
  { value: "closed_confirmed", label: "Closed (Confirmed)" },
];

export function CaseDetailPanel({
  caseItem,
  actionLoading,
  actionMessage,
  onUpdateStatus,
  onAddNote,
  onOpenTransaction,
}: CaseDetailPanelProps) {
  const { user } = useAuth();
  const [noteInput, setNoteInput] = React.useState("");

  if (!caseItem) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-xs text-rp-text-secondary">
          Select an investigation case from the queue to inspect evidence,
          audit history, and investigator notes.
        </CardContent>
      </Card>
    );
  }

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    await onAddNote(caseItem.caseId, noteInput, user.name || "Investigator");
    setNoteInput("");
  };

  return (
    <Card>
      <CardHeader className="space-y-3 border-b border-rp-border">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-rp-primary">
                {caseItem.caseId}
              </span>
              <CaseStatusBadge status={caseItem.status} />
              <RiskBadge level={caseItem.severity} />
              {caseItem.isSynthetic ? <SyntheticDataBadge /> : null}
            </div>
            <CardTitle className="text-base">{caseItem.title}</CardTitle>
            <CardDescription>
              Customer: {caseItem.customerName} ({caseItem.customerId}) · Assignee:{" "}
              {caseItem.assignee}
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={`/customers/${encodeURIComponent(caseItem.customerId)}`}>
              <span>Customer</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>

        {actionMessage ? (
          <div
            role="status"
            className={
              actionMessage.type === "error"
                ? "rounded-md border border-rp-critical/40 bg-rp-critical/10 px-3 py-2 text-xs text-rp-critical"
                : "flex items-center gap-2 rounded-md border border-rp-success/40 bg-rp-success/10 px-3 py-2 text-xs text-emerald-300"
            }
          >
            {actionMessage.type === "success" ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : null}
            <span>{actionMessage.text}</span>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-rp-text-secondary">
            Investigation Summary
          </h3>
          <p className="text-xs leading-relaxed text-rp-text">
            {caseItem.summary}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-rp-border bg-rp-sidebar/50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
              Linked Accounts ({caseItem.linkedAccountIds.length})
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {caseItem.linkedAccountIds.map((accId) => (
                <Badge key={accId} variant="neutral" className="font-mono">
                  {accId}
                </Badge>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-rp-border bg-rp-sidebar/50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
              Linked Transactions ({caseItem.linkedTransactionIds.length})
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {caseItem.linkedTransactionIds.map((txId) =>
                onOpenTransaction ? (
                  <button
                    key={txId}
                    type="button"
                    onClick={() => onOpenTransaction(txId)}
                    className="rounded-md border border-rp-primary/30 bg-rp-primary/10 px-2 py-0.5 font-mono text-xs text-rp-primary hover:bg-rp-primary/20"
                  >
                    {txId}
                  </button>
                ) : (
                  <Badge key={txId} variant="info" className="font-mono">
                    {txId}
                  </Badge>
                ),
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-rp-text-secondary">
            Contributing Risk Indicators ({caseItem.indicators.length})
          </h3>
          <IndicatorList indicators={caseItem.indicators} />
        </div>

        <div className="space-y-2 rounded-lg border border-rp-border bg-rp-sidebar/50 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-rp-text">
            <ShieldCheck className="h-3.5 w-3.5 text-rp-primary" />
            <span>Customer Intelligence Context (Person 3)</span>
          </div>
          {caseItem.customerIntelligence ? (
            <div className="grid grid-cols-2 gap-2 text-xs text-rp-text-secondary">
              <span>
                Onboarding:{" "}
                <strong className="text-rp-text">
                  {caseItem.customerIntelligence.onboardingStatus ?? "N/A"}
                </strong>
              </span>
              <span>
                Liveness:{" "}
                <strong className="text-rp-text">
                  {caseItem.customerIntelligence.livenessCheckStatus ?? "N/A"}
                </strong>
              </span>
              <span>
                Device Trust:{" "}
                <strong className="text-rp-text">
                  {caseItem.customerIntelligence.deviceTrustLevel ?? "N/A"}
                </strong>
              </span>
              <span>
                Digital Signature:{" "}
                <strong className="text-rp-text">
                  {caseItem.customerIntelligence.digitalSignatureVerified === undefined
                    ? "N/A"
                    : caseItem.customerIntelligence.digitalSignatureVerified
                      ? "Verified"
                      : "Unverified"}
                </strong>
              </span>
            </div>
          ) : (
            <p className="text-xs text-rp-text-secondary">
              Customer intelligence telemetry is not attached to this case yet.
            </p>
          )}
        </div>

        <div className="space-y-2 border-t border-rp-border pt-4">
          <label
            htmlFor="case-status-select"
            className="block text-xs font-semibold uppercase tracking-wider text-rp-text-secondary"
          >
            Update Case Status
          </label>
          <select
            id="case-status-select"
            aria-label="Update case status"
            value={caseItem.status}
            disabled={actionLoading}
            onChange={(e) =>
              void onUpdateStatus(
                caseItem.caseId,
                e.target.value as CaseWorkflowStatus,
              )
            }
            className="h-9 w-full rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary disabled:opacity-60"
          >
            {WORKFLOW_STATUSES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3 border-t border-rp-border pt-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rp-text-secondary">
            <FileText className="h-3.5 w-3.5" />
            <span>Investigator Notes ({caseItem.notes.length})</span>
          </div>

          <div className="space-y-2">
            {caseItem.notes.map((note) => (
              <div
                key={note.id}
                className="rounded-lg border border-rp-border bg-rp-sidebar/50 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between text-[11px] text-rp-text-secondary">
                  <span className="font-medium text-rp-text">{note.author}</span>
                  <span>{new Date(note.createdAt).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-rp-text-secondary">{note.content}</p>
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void handleNoteSubmit(e)} className="flex gap-2">
            <Input
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Add investigator note..."
              aria-label="Add investigator note"
              disabled={actionLoading}
            />
            <Button
              type="submit"
              size="sm"
              disabled={actionLoading || !noteInput.trim()}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>Add</span>
            </Button>
          </form>
        </div>

        <div className="space-y-2.5 border-t border-rp-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rp-text-secondary">
              <History className="h-3.5 w-3.5" />
              <span>Audit History ({caseItem.auditTrail.length})</span>
            </div>
            {caseItem.isSynthetic ? (
              <Badge variant="warning">Demo Audit Entries</Badge>
            ) : null}
          </div>
          <div className="space-y-2">
            {caseItem.auditTrail.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border border-rp-border bg-rp-sidebar/40 p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-medium text-rp-text">
                    {entry.action}
                  </span>
                  <span className="text-[11px] text-rp-text-secondary">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-rp-text-secondary">
                  Actor: {entry.actor}
                  {entry.details ? ` · ${entry.details}` : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
