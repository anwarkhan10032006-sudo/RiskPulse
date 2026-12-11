"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  ArrowUpRight,
  Bell,
  Briefcase,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  ShieldAlert,
  User,
  UserCheck,
} from "lucide-react";
import type { AlertAssigneeOption, LiveAlertRecord } from "../types";

interface AlertDetailsPanelProps {
  alert: LiveAlertRecord | null;
  assignees: AlertAssigneeOption[];
  canManageCasesAndResolve: boolean;
  busyAction: string | null;
  onAcknowledge: (alert: LiveAlertRecord) => void;
  onAssign: (alert: LiveAlertRecord, assigneeId: string | null) => void;
  onEscalate: (alert: LiveAlertRecord, reason: string) => void;
  onResolve: (
    alert: LiveAlertRecord,
    status: "RESOLVED" | "FALSE_POSITIVE",
    note: string,
  ) => void;
  onCreateCase: (alert: LiveAlertRecord) => void;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAmount(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString("en-IN")}`;
}

export function AlertDetailsPanel({
  alert,
  assignees,
  canManageCasesAndResolve,
  busyAction,
  onAcknowledge,
  onAssign,
  onEscalate,
  onResolve,
  onCreateCase,
}: AlertDetailsPanelProps) {
  const [selectedAssigneeId, setSelectedAssigneeId] = React.useState("");
  const [escalationReason, setEscalationReason] = React.useState("");
  const [resolutionNote, setResolutionNote] = React.useState("");
  const [showEscalateBox, setShowEscalateBox] = React.useState(false);
  const [showResolveBox, setShowResolveBox] = React.useState(false);

  // Sync local action inputs when switching alerts (via key-reset wrapper or ref tracking)
  const alertId = alert?.id ?? "";
  const prevAlertIdRef = React.useRef(alertId);
  if (prevAlertIdRef.current !== alertId) {
    prevAlertIdRef.current = alertId;
  }

  if (!alert) {
    return (
      <section
        aria-label="Alert Details & Actions"
        className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border px-6 py-12 text-center"
        style={{
          backgroundColor: "var(--ci-card)",
          borderColor: "var(--ci-border)",
        }}
      >
        <Bell
          className="h-6 w-6"
          style={{ color: "var(--ci-accent)" }}
        />
        <p
          className="mt-3 text-sm font-semibold"
          style={{ color: "var(--ci-text)" }}
        >
          Select an alert from the list to inspect details and take action.
        </p>
        <p
          className="mt-1 max-w-xs text-xs"
          style={{ color: "var(--ci-text-secondary)" }}
        >
          Review why it triggered, inspect related customer and transaction
          details, or escalate directly into an investigation case.
        </p>
      </section>
    );
  }

  const isClosed =
    alert.status === "RESOLVED" || alert.status === "FALSE_POSITIVE";
  const effectiveAssignee =
    selectedAssigneeId || alert.assignedToId || "";

  return (
    <section
      key={alert.id}
      aria-label="Alert Details & Actions"
      className="min-w-0 space-y-4 rounded-xl border p-5"
      style={{
        backgroundColor: "var(--ci-card)",
        borderColor: "var(--ci-border)",
      }}
    >
      {/* Title & Risk Score Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize"
              style={{
                backgroundColor: "var(--ci-accent-soft)",
                color: "var(--ci-accent)",
              }}
            >
              {alert.severity} Risk
            </span>
            <span
              className="rounded-md border px-2 py-0.5 text-[11px] font-medium"
              style={{
                borderColor: "var(--ci-border)",
                color: "var(--ci-text-secondary)",
              }}
            >
              {alert.status.replace(/_/g, " ")}
            </span>
          </div>
          <h2
            className="mt-1.5 text-base font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            {alert.title}
          </h2>
          <p className="text-[11px]" style={{ color: "var(--ci-text-secondary)" }}>
            Triggered {formatDateTime(alert.createdAt)}
          </p>
        </div>

        <div
          className="shrink-0 rounded-xl border px-3.5 py-2 text-right"
          style={{
            backgroundColor: "var(--ci-subtle)",
            borderColor: "var(--ci-border)",
          }}
        >
          <p
            className="text-[10px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Risk Score
          </p>
          <p
            className="text-lg font-bold tracking-tight"
            style={{ color: "var(--ci-text)" }}
          >
            {alert.riskScore} / 100
          </p>
        </div>
      </div>

      {/* Reason for Alert */}
      <div
        className="rounded-xl border p-3.5"
        style={{
          backgroundColor: "var(--ci-subtle)",
          borderColor: "var(--ci-border)",
        }}
      >
        <p
          className="text-[11px] font-semibold uppercase tracking-wide"
          style={{ color: "var(--ci-text-secondary)" }}
        >
          Reason for Alert
        </p>
        <p
          className="mt-1 text-xs leading-relaxed"
          style={{ color: "var(--ci-text)" }}
        >
          {alert.reason}
        </p>
      </div>

      {/* Related Customer + Related Transaction */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className="rounded-xl border p-3.5"
          style={{
            backgroundColor: "var(--ci-subtle)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              <User className="h-3.5 w-3.5" />
              <span>Related Customer</span>
            </span>
            <Link
              href={`/customers/${encodeURIComponent(alert.customerId)}`}
              className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline"
              style={{ color: "var(--ci-accent)" }}
            >
              <span>Open Profile</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
          <p
            className="mt-1.5 text-xs font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            {alert.customerName}
          </p>
          <p
            className="text-[11px]"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            ID: {alert.customerExternalId}
          </p>
        </div>

        <div
          className="rounded-xl border p-3.5"
          style={{
            backgroundColor: "var(--ci-subtle)",
            borderColor: "var(--ci-border)",
          }}
        >
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            <span>Related Transaction</span>
          </span>
          {alert.transaction ? (
            <>
              <p
                className="mt-1.5 text-xs font-semibold"
                style={{ color: "var(--ci-text)" }}
              >
                {formatAmount(
                  alert.transaction.amount,
                  alert.transaction.currency,
                )}{" "}
                · {alert.transaction.channel}
              </p>
              <p
                className="text-[11px]"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                {alert.transaction.status}
                {alert.transaction.location
                  ? ` · ${alert.transaction.location}`
                  : ""}
                {alert.transaction.country
                  ? `, ${alert.transaction.country}`
                  : ""}
              </p>
              <p
                className="text-[11px]"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                {formatDateTime(alert.transaction.timestamp)}
              </p>
            </>
          ) : (
            <p
              className="mt-1.5 text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              No specific transaction linked.
            </p>
          )}
        </div>
      </div>

      {/* Supporting Evidence */}
      <div>
        <h3
          className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide"
          style={{ color: "var(--ci-text-secondary)" }}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>Supporting Evidence</span>
        </h3>
        {alert.supportingEvidence.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--ci-text-secondary)" }}>
            Supporting risk details are recorded in the alert summary above.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {alert.supportingEvidence.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed"
                style={{
                  backgroundColor: "var(--ci-subtle)",
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text)",
                }}
              >
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: "var(--ci-accent)" }}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Investigator Action Controls */}
      <div
        className="space-y-3 border-t pt-4"
        style={{ borderColor: "var(--ci-border)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            className="text-[11px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Actions
          </h3>
          {!canManageCasesAndResolve ? (
            <span
              className="inline-flex items-center gap-1 text-[11px]"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              <Lock className="h-3 w-3" />
              <span>Assign, Resolve &amp; Create Case require Investigator or Admin</span>
            </span>
          ) : null}
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap gap-2">
          {/* Acknowledge */}
          <button
            type="button"
            disabled={!alert.isUnread || isClosed || busyAction !== null}
            onClick={() => onAcknowledge(alert)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-subtle)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            {busyAction === "acknowledge" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            <span>{alert.isUnread ? "Acknowledge" : "Acknowledged"}</span>
          </button>

          {/* Escalate */}
          <button
            type="button"
            disabled={isClosed || busyAction !== null}
            onClick={() => {
              setShowResolveBox(false);
              setShowEscalateBox((prev) => !prev);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-subtle)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>Escalate</span>
          </button>

          {/* Resolve */}
          <button
            type="button"
            disabled={!canManageCasesAndResolve || isClosed || busyAction !== null}
            onClick={() => {
              setShowEscalateBox(false);
              setShowResolveBox((prev) => !prev);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-subtle)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Resolve</span>
          </button>

          {/* Create Case or Open Linked Case */}
          {alert.convertedCaseId ? (
            <Link
              href={`/fraud-intelligence?investigationId=${encodeURIComponent(alert.convertedCaseId)}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Open Case</span>
            </Link>
          ) : (
            <button
              type="button"
              disabled={!canManageCasesAndResolve || busyAction !== null}
              onClick={() => onCreateCase(alert)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45 cursor-pointer"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              {busyAction === "create-case" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Briefcase className="h-3.5 w-3.5" />
              )}
              <span>Create Case</span>
            </button>
          )}
        </div>

        {/* Assign Control */}
        <div
          className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5"
          style={{
            backgroundColor: "var(--ci-subtle)",
            borderColor: "var(--ci-border)",
          }}
        >
          <UserCheck
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--ci-text-secondary)" }}
          />
          <select
            aria-label="Assign alert to staff member"
            value={effectiveAssignee}
            disabled={!canManageCasesAndResolve || busyAction !== null}
            onChange={(e) => setSelectedAssigneeId(e.target.value)}
            className="h-8 min-w-[160px] flex-1 rounded-lg border px-2.5 text-xs focus:outline-none disabled:opacity-50"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <option value="">Unassigned</option>
            {assignees.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name} ({member.role})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!canManageCasesAndResolve || busyAction !== null}
            onClick={() => onAssign(alert, effectiveAssignee || null)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            {busyAction === "assign" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : null}
            <span>Assign</span>
          </button>
        </div>

        {/* Inline Escalate Form */}
        {showEscalateBox ? (
          <div
            className="space-y-2 rounded-lg border p-3"
            style={{
              backgroundColor: "var(--ci-subtle)",
              borderColor: "var(--ci-border)",
            }}
          >
            <label
              htmlFor="alert-escalation-reason"
              className="block text-[11px] font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Escalation reason
            </label>
            <input
              id="alert-escalation-reason"
              type="text"
              value={escalationReason}
              onChange={(e) => setEscalationReason(e.target.value)}
              placeholder="Briefly explain why this alert needs urgent investigation..."
              className="h-8 w-full rounded-lg border px-2.5 text-xs focus:outline-none"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEscalateBox(false)}
                className="h-7 rounded-lg px-2.5 text-xs font-medium cursor-pointer"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => {
                  const text =
                    escalationReason.trim() ||
                    "Escalated for priority investigator review.";
                  onEscalate(alert, text);
                  setEscalationReason("");
                  setShowEscalateBox(false);
                }}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--ci-accent)" }}
              >
                {busyAction === "escalate" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : null}
                <span>Confirm Escalation</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Inline Resolve Form */}
        {showResolveBox ? (
          <div
            className="space-y-2 rounded-lg border p-3"
            style={{
              backgroundColor: "var(--ci-subtle)",
              borderColor: "var(--ci-border)",
            }}
          >
            <label
              htmlFor="alert-resolution-note"
              className="block text-[11px] font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Resolution note (optional)
            </label>
            <input
              id="alert-resolution-note"
              type="text"
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="Add a brief outcome summary..."
              className="h-8 w-full rounded-lg border px-2.5 text-xs focus:outline-none"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResolveBox(false)}
                className="h-7 rounded-lg px-2.5 text-xs font-medium cursor-pointer"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => {
                  onResolve(alert, "FALSE_POSITIVE", resolutionNote);
                  setResolutionNote("");
                  setShowResolveBox(false);
                }}
                className="h-7 rounded-lg border px-3 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--ci-card)",
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text)",
                }}
              >
                Mark False Positive
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => {
                  onResolve(alert, "RESOLVED", resolutionNote);
                  setResolutionNote("");
                  setShowResolveBox(false);
                }}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--ci-accent)" }}
              >
                {busyAction === "resolve" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : null}
                <span>Mark Resolved</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
