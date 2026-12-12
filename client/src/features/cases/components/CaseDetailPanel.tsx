"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileText,
  History,
  Link2,
  MessageSquarePlus,
  Paperclip,
  ShieldCheck,
  UserCheck,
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
import { useAuth } from "@/features/auth";
import type { CaseWorkflowStatus, InvestigationCase } from "@/features/fraud-intelligence/types";
import { IndicatorList } from "@/features/fraud-intelligence/components/shared/IndicatorList";
import { CaseStatusBadge } from "./CaseStatusBadge";

interface CaseDetailPanelProps {
  caseItem: InvestigationCase | null;
  assignees?: Array<{ id: string; name: string; email: string; role: string }>;
  actionLoading: boolean;
  actionMessage: { type: "success" | "error"; text: string } | null;
  onUpdateStatus: (
    caseId: string,
    status: CaseWorkflowStatus,
    reason?: string,
  ) => Promise<void>;
  onUpdateDetails?: (
    caseId: string,
    patch: {
      priority?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
      assignedToId?: string | null;
      dueAt?: string | null;
      escalationReason?: string;
      closureReason?: string;
      relatedCaseIds?: string[];
    },
  ) => Promise<void>;
  onAttachEvidence?: (
    caseId: string,
    payload: {
      title: string;
      entityType: "TRANSACTION" | "DEVICE" | "ALERT" | "NETWORK" | "DOCUMENT" | "NOTE";
      entityId: string;
      notes?: string;
    },
  ) => Promise<void>;
  onSubmitReview?: (
    caseId: string,
    payload: { reviewStatus: "APPROVED" | "CHANGES_REQUESTED"; reviewNotes: string },
  ) => Promise<void>;
  onDownloadReport?: (caseId: string) => Promise<void>;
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
  assignees = [],
  actionLoading,
  actionMessage,
  onUpdateStatus,
  onUpdateDetails,
  onAttachEvidence,
  onSubmitReview,
  onDownloadReport,
  onAddNote,
  onOpenTransaction,
}: CaseDetailPanelProps) {
  const { user } = useAuth();
  const [noteInput, setNoteInput] = React.useState("");
  const [statusReason, setStatusReason] = React.useState("");
  const [attTitle, setAttTitle] = React.useState("");
  const [attType, setAttType] = React.useState<
    "TRANSACTION" | "DEVICE" | "ALERT" | "NETWORK" | "DOCUMENT" | "NOTE"
  >("TRANSACTION");
  const [attEntityId, setAttEntityId] = React.useState("");
  const [reviewNotes, setReviewNotes] = React.useState("");
  const [relatedCaseInput, setRelatedCaseInput] = React.useState("");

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

  const handleAttachmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAttachEvidence || !attTitle.trim() || !attEntityId.trim()) return;
    await onAttachEvidence(caseItem.caseId, {
      title: attTitle.trim(),
      entityType: attType,
      entityId: attEntityId.trim(),
    });
    setAttTitle("");
    setAttEntityId("");
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="space-y-3 border-b border-rp-border p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-rp-primary">
                {caseItem.caseId}
              </span>
              <CaseStatusBadge status={caseItem.status} />
              <RiskBadge level={caseItem.severity} />
              {caseItem.reviewStatus ? (
                <Badge
                  variant={
                    caseItem.reviewStatus === "APPROVED" ? "success" : "warning"
                  }
                >
                  Supervisor: {caseItem.reviewStatus}
                </Badge>
              ) : null}
              {caseItem.isSynthetic ? <SyntheticDataBadge /> : null}
            </div>
            <CardTitle className="text-base">{caseItem.title}</CardTitle>
            <CardDescription>
              Customer: {caseItem.customerName} ({caseItem.customerId}) · Assignee:{" "}
              {caseItem.assignee}
              {caseItem.dueAt
                ? ` · SLA Due: ${new Date(caseItem.dueAt).toLocaleDateString()}`
                : ""}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {onDownloadReport && !caseItem.isSynthetic ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void onDownloadReport(caseItem.caseId)}
                disabled={actionLoading}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Report</span>
              </Button>
            ) : null}
            <Button asChild variant="outline" size="sm">
              <Link href={`/customers/${encodeURIComponent(caseItem.customerId)}`}>
                <span>Customer</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>

        {actionMessage ? (
          <div
            role="status"
            className={
              actionMessage.type === "error"
                ? "rounded-md border border-rp-critical/40 bg-rp-critical/10 px-3 py-2 text-xs text-rp-critical"
                : "flex items-center gap-2 rounded-md border border-rp-success/40 bg-rp-success/10 px-3 py-2 text-xs text-emerald-700"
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
          {caseItem.escalationReason ? (
            <p className="rounded bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700">
              Escalation Reason: {caseItem.escalationReason}
            </p>
          ) : null}
          {caseItem.closureReason ? (
            <p className="rounded bg-rp-sidebar px-2.5 py-1.5 text-xs text-rp-text-secondary">
              Closure Reason: {caseItem.closureReason}
            </p>
          ) : null}
        </div>

        {/* Assignment, Priority & SLA Controls */}
        {onUpdateDetails ? (
          <div className="grid gap-3 rounded-lg border border-rp-border bg-rp-sidebar/50 p-3 sm:grid-cols-3 text-xs">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase text-rp-text-secondary">
                Assign Investigator
              </label>
              <select
                aria-label="Assign investigator"
                value={caseItem.assignedToId ?? ""}
                disabled={actionLoading}
                onChange={(e) =>
                  void onUpdateDetails(caseItem.caseId, {
                    assignedToId: e.target.value || null,
                  })
                }
                className="h-8 w-full rounded-md border border-rp-border bg-rp-card px-2 text-xs text-rp-text"
              >
                <option value="">Unassigned</option>
                {assignees.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.role})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase text-rp-text-secondary">
                Priority
              </label>
              <select
                aria-label="Case priority"
                value={caseItem.severity.toUpperCase()}
                disabled={actionLoading}
                onChange={(e) =>
                  void onUpdateDetails(caseItem.caseId, {
                    priority: e.target.value as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
                  })
                }
                className="h-8 w-full rounded-md border border-rp-border bg-rp-card px-2 text-xs text-rp-text"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase text-rp-text-secondary">
                SLA Deadline
              </label>
              <Input
                type="date"
                aria-label="Case deadline"
                value={
                  caseItem.dueAt
                    ? new Date(caseItem.dueAt).toISOString().slice(0, 10)
                    : ""
                }
                disabled={actionLoading}
                onChange={(e) =>
                  void onUpdateDetails(caseItem.caseId, {
                    dueAt: e.target.value
                      ? new Date(e.target.value).toISOString()
                      : null,
                  })
                }
                className="h-8 text-xs"
              />
            </div>
          </div>
        ) : null}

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

        {/* Related Cases Linking */}
        <div className="space-y-2 rounded-lg border border-rp-border bg-rp-sidebar/50 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-rp-text">
            <Link2 className="h-3.5 w-3.5 text-rp-primary" />
            <span>Related Cases ({caseItem.relatedCases?.length ?? 0})</span>
          </div>
          {(caseItem.relatedCases ?? []).length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {caseItem.relatedCases!.map((rc) => (
                <Badge key={rc.id} variant="info" className="font-mono">
                  {rc.caseNumber} ({rc.status})
                </Badge>
              ))}
            </div>
          ) : null}
          {onUpdateDetails ? (
            <div className="flex gap-2">
              <Input
                value={relatedCaseInput}
                onChange={(e) => setRelatedCaseInput(e.target.value)}
                placeholder="Link related Case ID or CASE-2026-..."
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={actionLoading || !relatedCaseInput.trim()}
                onClick={() => {
                  const nextIds = Array.from(
                    new Set([
                      ...(caseItem.relatedCases ?? []).map((r) => r.caseNumber),
                      relatedCaseInput.trim(),
                    ]),
                  );
                  void onUpdateDetails(caseItem.caseId, {
                    relatedCaseIds: nextIds,
                  });
                  setRelatedCaseInput("");
                }}
              >
                Link
              </Button>
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-rp-text-secondary">
            Contributing Risk Indicators ({caseItem.indicators.length})
          </h3>
          <IndicatorList indicators={caseItem.indicators} />
        </div>

        {/* Evidence Attachments */}
        <div className="space-y-2.5 rounded-lg border border-rp-border bg-rp-sidebar/50 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-rp-text">
            <Paperclip className="h-3.5 w-3.5 text-rp-primary" />
            <span>
              Evidence Attachments ({caseItem.evidenceAttachments?.length ?? 0})
            </span>
          </div>
          {(caseItem.evidenceAttachments ?? []).map((att) => (
            <div
              key={att.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-rp-border bg-rp-card px-2.5 py-2"
            >
              <div>
                <span className="font-medium text-rp-text">{att.title}</span>
                <span className="ml-2 font-mono text-[11px] text-rp-text-secondary">
                  {att.entityType}: {att.entityId}
                </span>
              </div>
              <span className="text-[10px] text-rp-text-muted">
                {new Date(att.addedAt).toLocaleString()}
              </span>
            </div>
          ))}
          {onAttachEvidence ? (
            <form
              onSubmit={(e) => void handleAttachmentSubmit(e)}
              className="grid gap-2 sm:grid-cols-4"
            >
              <Input
                value={attTitle}
                onChange={(e) => setAttTitle(e.target.value)}
                placeholder="Evidence title"
                className="h-8 text-xs sm:col-span-2"
              />
              <select
                value={attType}
                onChange={(e) =>
                  setAttType(
                    e.target.value as
                      | "TRANSACTION"
                      | "DEVICE"
                      | "ALERT"
                      | "NETWORK"
                      | "DOCUMENT"
                      | "NOTE",
                  )
                }
                className="h-8 rounded-md border border-rp-border bg-rp-card px-2 text-xs text-rp-text"
              >
                <option value="TRANSACTION">Transaction</option>
                <option value="DEVICE">Device</option>
                <option value="ALERT">Alert</option>
                <option value="NETWORK">Network Snapshot</option>
                <option value="DOCUMENT">KYC Document</option>
              </select>
              <div className="flex gap-1.5">
                <Input
                  value={attEntityId}
                  onChange={(e) => setAttEntityId(e.target.value)}
                  placeholder="Record ID"
                  className="h-8 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  className="h-8"
                  disabled={actionLoading || !attTitle.trim() || !attEntityId.trim()}
                >
                  Attach
                </Button>
              </div>
            </form>
          ) : null}
        </div>

        <div className="space-y-2 rounded-lg border border-rp-border bg-rp-sidebar/50 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-rp-text">
            <ShieldCheck className="h-3.5 w-3.5 text-rp-primary" />
            <span>Customer Safety Context</span>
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

        {/* Status Transition with Escalation / Closure Reason */}
        <div className="space-y-2 border-t border-rp-border pt-4">
          <label
            htmlFor="case-status-select"
            className="block text-xs font-semibold uppercase tracking-wider text-rp-text-secondary"
          >
            Update Case Status &amp; Rationale
          </label>
          <Input
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
            placeholder="Optional escalation or closure rationale (logged to status history)..."
            className="h-8 text-xs"
          />
          <select
            id="case-status-select"
            aria-label="Update case status"
            value={caseItem.status}
            disabled={actionLoading}
            onChange={(e) =>
              void onUpdateStatus(
                caseItem.caseId,
                e.target.value as CaseWorkflowStatus,
                statusReason.trim() || undefined,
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

        {/* Supervisor Review (Admin only) */}
        {onSubmitReview && user.role === "Admin" ? (
          <div className="space-y-2 rounded-lg border border-rp-primary/30 bg-rp-primary/5 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-rp-text">
              <UserCheck className="h-3.5 w-3.5 text-rp-primary" />
              <span>Supervisor Review &amp; Sign-Off</span>
            </div>
            {caseItem.reviewedByName ? (
              <p className="text-rp-text-secondary">
                Last reviewed by <strong className="text-rp-text">{caseItem.reviewedByName}</strong>:{" "}
                {caseItem.reviewStatus} — {caseItem.reviewNotes}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Input
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Supervisor review notes..."
                className="h-8 flex-1 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={actionLoading || reviewNotes.trim().length < 3}
                onClick={() => {
                  void onSubmitReview(caseItem.caseId, {
                    reviewStatus: "APPROVED",
                    reviewNotes: reviewNotes.trim(),
                  });
                  setReviewNotes("");
                }}
              >
                Approve
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={actionLoading || reviewNotes.trim().length < 3}
                onClick={() => {
                  void onSubmitReview(caseItem.caseId, {
                    reviewStatus: "CHANGES_REQUESTED",
                    reviewNotes: reviewNotes.trim(),
                  });
                  setReviewNotes("");
                }}
              >
                Request Changes
              </Button>
            </div>
          </div>
        ) : null}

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

        {/* Status History & Audit History */}
        <div className="space-y-2.5 border-t border-rp-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rp-text-secondary">
              <History className="h-3.5 w-3.5" />
              <span>
                Status &amp; Audit Timeline (
                {(caseItem.statusHistory?.length ?? 0) + caseItem.auditTrail.length})
              </span>
            </div>
            {caseItem.isSynthetic ? (
              <Badge variant="warning">Demo Audit Entries</Badge>
            ) : null}
          </div>
          <div className="space-y-2">
            {(caseItem.statusHistory ?? []).map((st) => (
              <div
                key={st.id}
                className="rounded-lg border border-rp-border bg-rp-sidebar/40 p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-medium text-rp-primary">
                    {st.fromStatus ? `${st.fromStatus} -> ${st.toStatus}` : `CREATED (${st.toStatus})`}
                  </span>
                  <span className="text-[11px] text-rp-text-secondary">
                    {new Date(st.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-rp-text-secondary">
                  {st.actor ? `Actor: ${st.actor.name} · ` : ""}
                  {st.reason ?? ""}
                </p>
              </div>
            ))}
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
