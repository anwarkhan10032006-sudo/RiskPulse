"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Download,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/features/auth";
import { resolveEffectiveTheme } from "@/features/settings/preferences";
import { connectAlertSocket } from "@/lib/socket";
import {
  acknowledgeLiveAlert,
  assignLiveAlert,
  buildAlertsCsv,
  createCaseFromAlert,
  escalateLiveAlert,
  fetchAlertAssignees,
  fetchLiveAlerts,
  resolveLiveAlert,
} from "../alertsApi";
import type {
  AlertAssigneeOption,
  AlertSeverity,
  LiveAlertRecord,
} from "../types";
import { AlertDetailsPanel } from "./AlertDetailsPanel";
import { AlertListSection } from "./AlertListSection";
import { AlertOverviewSection } from "./AlertOverviewSection";

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function AlertsWorkspace() {
  const searchParams = useSearchParams();
  const urlAlertId = searchParams.get("alertId");
  const { user, isAuthenticated, appPrefs } = useAuth();
  const effectiveTheme = resolveEffectiveTheme(appPrefs.theme);
  const canManageCasesAndResolve =
    user.role === "Admin" || user.role === "Investigator";

  const [refreshTick, setRefreshTick] = React.useState(0);
  const [loadState, setLoadState] = React.useState<{
    tick: number;
    alerts: LiveAlertRecord[];
    assignees: AlertAssigneeOption[];
    error: string | null;
  }>({ tick: -1, alerts: [], assignees: [], error: null });

  const [selectedAlertId, setSelectedAlertId] = React.useState<string | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = React.useState("");
  const [severityFilter, setSeverityFilter] = React.useState<
    AlertSeverity | "all"
  >("all");
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [exportMenuOpen, setExportMenuOpen] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  const exportRef = React.useRef<HTMLDivElement | null>(null);

  // Close export menu on outside click
  React.useEffect(() => {
    if (!exportMenuOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (
        exportRef.current &&
        !exportRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [exportMenuOpen]);

  // 1. Load live alerts + assignees
  React.useEffect(() => {
    const controller = new AbortController();

    void Promise.all([
      fetchLiveAlerts(controller.signal),
      fetchAlertAssignees(controller.signal),
    ])
      .then(([alerts, assignees]) => {
        if (controller.signal.aborted) return;
        setLoadState({
          tick: refreshTick,
          alerts,
          assignees,
          error: null,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadState((prev) => ({
          tick: refreshTick,
          alerts: prev.alerts,
          assignees: prev.assignees,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load alerts. Please try again.",
        }));
      });

    return () => controller.abort();
  }, [refreshTick]);

  // 2. Real-time Socket.IO sync (alert:created & alert:updated)
  React.useEffect(() => {
    if (!isAuthenticated) return;
    const disconnect = connectAlertSocket({
      onStatusChange: () => {},
      onAlertCreated: () => {
        setRefreshTick((n) => n + 1);
      },
      onAlertUpdated: () => {
        setRefreshTick((n) => n + 1);
      },
    });
    return () => disconnect();
  }, [isAuthenticated]);

  const loading = loadState.tick !== refreshTick;
  const alerts = loadState.alerts;
  const assignees = loadState.assignees;
  const loadError = loadState.error;

  const filteredAlerts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((item) => {
      if (severityFilter !== "all" && item.severity !== severityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.customerExternalId.toLowerCase().includes(q) ||
        item.reason.toLowerCase().includes(q)
      );
    });
  }, [alerts, searchQuery, severityFilter]);

  const activeAlertId = selectedAlertId ?? urlAlertId;

  const selectedAlert = React.useMemo(() => {
    if (!activeAlertId) return null;
    return alerts.find((item) => item.id === activeAlertId) ?? null;
  }, [alerts, activeAlertId]);

  const unreadAlerts = React.useMemo(
    () => alerts.filter((item) => item.isUnread),
    [alerts],
  );

  const patchAlertInState = (updated: LiveAlertRecord) => {
    setLoadState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((item) =>
        item.id === updated.id
          ? {
              ...item,
              ...updated,
              // Preserve transaction & evidence if partial update response omitted them
              transaction: updated.transaction ?? item.transaction,
              supportingEvidence:
                updated.supportingEvidence.length > 0
                  ? updated.supportingEvidence
                  : item.supportingEvidence,
            }
          : item,
      ),
    }));
  };

  const handleMarkAllRead = async () => {
    if (unreadAlerts.length === 0) {
      setFeedback({
        kind: "success",
        message: "All alerts are already marked read.",
      });
      return;
    }

    setMarkingAll(true);
    setFeedback(null);
    try {
      const results = await Promise.allSettled(
        unreadAlerts.map((item) => acknowledgeLiveAlert(item.id)),
      );
      let updatedCount = 0;
      for (const res of results) {
        if (res.status === "fulfilled") {
          patchAlertInState(res.value);
          updatedCount += 1;
        }
      }
      setFeedback({
        kind: "success",
        message:
          updatedCount > 0
            ? `Marked ${updatedCount} alert${updatedCount === 1 ? "" : "s"} as read.`
            : "No unread alerts required updating.",
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        message:
          err instanceof Error
            ? err.message
            : "Unable to mark all alerts as read.",
      });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleExport = (format: "csv" | "json") => {
    setExportMenuOpen(false);
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === "csv") {
      const csv = buildAlertsCsv(filteredAlerts);
      triggerDownload(
        `riskpulse-alerts-${stamp}.csv`,
        csv,
        "text/csv; charset=utf-8",
      );
      setFeedback({
        kind: "success",
        message: `Exported ${filteredAlerts.length} alert(s) as CSV.`,
      });
      return;
    }

    triggerDownload(
      `riskpulse-alerts-${stamp}.json`,
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          count: filteredAlerts.length,
          alerts: filteredAlerts,
        },
        null,
        2,
      ),
      "application/json; charset=utf-8",
    );
    setFeedback({
      kind: "success",
      message: `Exported ${filteredAlerts.length} alert(s) as JSON.`,
    });
  };

  const handleAcknowledge = async (alert: LiveAlertRecord) => {
    setBusyAction("acknowledge");
    setFeedback(null);
    try {
      const updated = await acknowledgeLiveAlert(alert.id);
      patchAlertInState(updated);
      setFeedback({
        kind: "success",
        message: `Acknowledged "${alert.title}".`,
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        message:
          err instanceof Error ? err.message : "Unable to acknowledge alert.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAssign = async (
    alert: LiveAlertRecord,
    assigneeId: string | null,
  ) => {
    setBusyAction("assign");
    setFeedback(null);
    try {
      const updated = await assignLiveAlert(alert.id, assigneeId);
      patchAlertInState(updated);
      setFeedback({
        kind: "success",
        message: updated.assignedToName
          ? `Assigned alert to ${updated.assignedToName}.`
          : "Cleared alert assignment.",
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        message:
          err instanceof Error ? err.message : "Unable to assign alert.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleEscalate = async (alert: LiveAlertRecord, reason: string) => {
    setBusyAction("escalate");
    setFeedback(null);
    try {
      const updated = await escalateLiveAlert(alert.id, reason);
      patchAlertInState(updated);
      setFeedback({
        kind: "success",
        message: `Escalated "${alert.title}" for investigation.`,
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        message:
          err instanceof Error ? err.message : "Unable to escalate alert.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleResolve = async (
    alert: LiveAlertRecord,
    status: "RESOLVED" | "FALSE_POSITIVE",
    note: string,
  ) => {
    setBusyAction("resolve");
    setFeedback(null);
    try {
      const updated = await resolveLiveAlert(alert.id, status, note);
      patchAlertInState(updated);
      setFeedback({
        kind: "success",
        message:
          status === "FALSE_POSITIVE"
            ? `Marked "${alert.title}" as false positive.`
            : `Resolved "${alert.title}".`,
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        message:
          err instanceof Error ? err.message : "Unable to resolve alert.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateCase = async (alert: LiveAlertRecord) => {
    setBusyAction("create-case");
    setFeedback(null);
    try {
      const { alert: updated, caseNumber } = await createCaseFromAlert(
        alert.id,
      );
      patchAlertInState(updated);
      setFeedback({
        kind: "success",
        message: `Created investigation case ${caseNumber}.`,
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        message:
          err instanceof Error
            ? err.message
            : "Unable to create investigation case.",
      });
    } finally {
      setBusyAction(null);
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
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Page Header & Two Actions ONLY: Mark All Read + Export Alerts */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ color: "var(--ci-text)" }}
            >
              Alerts
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Monitor suspicious activity, review why it triggered, and take
              immediate action.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={markingAll || unreadAlerts.length === 0}
              onClick={() => void handleMarkAllRead()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              {markingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck
                  className="h-3.5 w-3.5"
                  style={{ color: "var(--ci-accent)" }}
                />
              )}
              <span>Mark All Read</span>
            </button>

            <div ref={exportRef} className="relative">
              <button
                type="button"
                disabled={filteredAlerts.length === 0}
                onClick={() => setExportMenuOpen((open) => !open)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: "var(--ci-accent)" }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Alerts</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {exportMenuOpen ? (
                <div
                  className="absolute right-0 z-30 mt-1.5 w-40 overflow-hidden rounded-lg border shadow-md"
                  style={{
                    backgroundColor: "var(--ci-card)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleExport("csv")}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium hover:opacity-80 cursor-pointer"
                    style={{ color: "var(--ci-text)" }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport("json")}
                    className="flex w-full items-center gap-2 border-t px-3 py-2 text-left text-xs font-medium hover:opacity-80 cursor-pointer"
                    style={{
                      borderColor: "var(--ci-border)",
                      color: "var(--ci-text)",
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export JSON</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Action Feedback Banner */}
        {feedback ? (
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
              feedback.kind === "error"
                ? "border-rose-400/50 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                : ""
            }`}
            style={
              feedback.kind === "success"
                ? {
                    backgroundColor: "var(--ci-accent-soft)",
                    borderColor: "var(--ci-border)",
                    color: "var(--ci-text)",
                  }
                : undefined
            }
          >
            <div className="flex items-center gap-2">
              {feedback.kind === "success" ? (
                <CheckCircle2
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--ci-accent)" }}
                />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* API Error State */}
        {loadError && !loading && alerts.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-xl border px-6 py-12 text-center"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
            }}
          >
            <AlertCircle className="h-7 w-7 text-rose-500" />
            <h2
              className="mt-3 text-base font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Unable to load alerts
            </h2>
            <p
              className="mt-1 max-w-md text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => setRefreshTick((n) => n + 1)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : null}

        {/* Loading Skeleton */}
        {loading && alerts.length === 0 && !loadError ? (
          <div className="space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-24 animate-pulse rounded-xl border"
                  style={{
                    backgroundColor: "var(--ci-card)",
                    borderColor: "var(--ci-border)",
                  }}
                />
              ))}
            </div>
            <div className="grid gap-5 lg:grid-cols-12">
              <div
                className="h-80 animate-pulse rounded-xl border lg:col-span-6"
                style={{
                  backgroundColor: "var(--ci-card)",
                  borderColor: "var(--ci-border)",
                }}
              />
              <div
                className="h-80 animate-pulse rounded-xl border lg:col-span-6"
                style={{
                  backgroundColor: "var(--ci-card)",
                  borderColor: "var(--ci-border)",
                }}
              />
            </div>
          </div>
        ) : null}

        {/* Exact Three Sections */}
        {(!loading || alerts.length > 0) && !loadError ? (
          <>
            {/* Section 1 — Alert Overview */}
            <AlertOverviewSection alerts={alerts} />

            {/* Section 2 (Alert List) & Section 3 (Alert Details & Actions) */}
            <div className="grid items-start gap-5 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-6">
                <AlertListSection
                  alerts={filteredAlerts}
                  totalAlertsCount={alerts.length}
                  selectedAlertId={activeAlertId}
                  searchQuery={searchQuery}
                  severityFilter={severityFilter}
                  onSearchChange={setSearchQuery}
                  onSeverityFilterChange={setSeverityFilter}
                  onSelectAlert={(alert) => setSelectedAlertId(alert.id)}
                  onResetFilters={() => {
                    setSearchQuery("");
                    setSeverityFilter("all");
                  }}
                />
              </div>

              <div className="min-w-0 lg:col-span-6">
                <AlertDetailsPanel
                  alert={selectedAlert}
                  assignees={assignees}
                  canManageCasesAndResolve={canManageCasesAndResolve}
                  busyAction={busyAction}
                  onAcknowledge={(a) => void handleAcknowledge(a)}
                  onAssign={(a, id) => void handleAssign(a, id)}
                  onEscalate={(a, reason) => void handleEscalate(a, reason)}
                  onResolve={(a, status, note) =>
                    void handleResolve(a, status, note)
                  }
                  onCreateCase={(a) => void handleCreateCase(a)}
                />
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
