"use client";

import * as React from "react";
import { Bell, Clock, FilterX, Search } from "lucide-react";
import type { AlertSeverity, LiveAlertRecord } from "../types";

interface AlertListSectionProps {
  alerts: LiveAlertRecord[];
  totalAlertsCount: number;
  selectedAlertId: string | null;
  searchQuery: string;
  severityFilter: AlertSeverity | "all";
  onSearchChange: (value: string) => void;
  onSeverityFilterChange: (next: AlertSeverity | "all") => void;
  onSelectAlert: (alert: LiveAlertRecord) => void;
  onResetFilters: () => void;
}

const SEVERITY_FILTERS: Array<{ value: AlertSeverity | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

function getSeverityBadgeColors(severity: AlertSeverity): {
  bg: string;
  text: string;
  label: string;
} {
  switch (severity) {
    case "critical":
      return {
        bg: "rgba(220, 38, 38, 0.14)",
        text: "#DC2626",
        label: "Critical",
      };
    case "high":
      return {
        bg: "rgba(217, 119, 54, 0.16)",
        text: "#D97736",
        label: "High",
      };
    case "medium":
      return {
        bg: "rgba(37, 99, 235, 0.14)",
        text: "#2563EB",
        label: "Medium",
      };
    default:
      return {
        bg: "rgba(5, 150, 105, 0.14)",
        text: "#059669",
        label: "Low",
      };
  }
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

export function AlertListSection({
  alerts,
  totalAlertsCount,
  selectedAlertId,
  searchQuery,
  severityFilter,
  onSearchChange,
  onSeverityFilterChange,
  onSelectAlert,
  onResetFilters,
}: AlertListSectionProps) {
  const hasFilters = searchQuery.trim().length > 0 || severityFilter !== "all";

  return (
    <section
      aria-label="Alert List"
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border"
      style={{
        backgroundColor: "var(--ci-card)",
        borderColor: "var(--ci-border)",
      }}
    >
      {/* Search + Severity Filter Pills */}
      <div
        className="space-y-3 border-b p-4"
        style={{ borderColor: "var(--ci-border)" }}
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5"
            style={{ color: "var(--ci-text-secondary)" }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by alert title, customer, or reason..."
            aria-label="Search alerts"
            className="h-9 w-full rounded-lg border pl-8 pr-3 text-xs focus:outline-none"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          />
        </div>

        <div
          role="group"
          aria-label="Filter alerts by risk level"
          className="flex flex-wrap items-center gap-1.5"
        >
          {SEVERITY_FILTERS.map((pill) => {
            const active = severityFilter === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                aria-pressed={active}
                onClick={() => onSeverityFilterChange(pill.value)}
                className="rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer"
                style={
                  active
                    ? {
                        backgroundColor: "var(--ci-accent)",
                        borderColor: "var(--ci-accent)",
                        color: "#FFFFFF",
                      }
                    : {
                        backgroundColor: "var(--ci-subtle)",
                        borderColor: "var(--ci-border)",
                        color: "var(--ci-text-secondary)",
                      }
                }
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Alert Rows */}
      {totalAlertsCount === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <Bell
            className="h-6 w-6"
            style={{ color: "var(--ci-text-secondary)" }}
          />
          <p
            className="mt-2.5 text-sm font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            No alerts recorded yet
          </p>
          <p
            className="mt-1 max-w-xs text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            New high-risk and critical fraud alerts will appear here in real
            time.
          </p>
        </div>
      ) : alerts.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <p
            className="text-sm font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            No alerts match your current search or filter
          </p>
          <p
            className="mt-1 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Try clearing your search term or selecting All severities.
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              <FilterX className="h-3.5 w-3.5" />
              <span>Reset Filters</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div
          className="divide-y"
          style={{ borderColor: "var(--ci-border)" }}
        >
          {alerts.map((alert) => {
            const isSelected = selectedAlertId === alert.id;
            const badge = getSeverityBadgeColors(alert.severity);
            return (
              <button
                key={alert.id}
                type="button"
                onClick={() => onSelectAlert(alert)}
                className="flex w-full flex-col gap-1.5 px-4 py-3.5 text-left transition-colors cursor-pointer"
                style={{
                  borderColor: "var(--ci-border)",
                  backgroundColor: isSelected
                    ? "var(--ci-accent-soft)"
                    : "transparent",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {alert.isUnread ? (
                      <span
                        title="Unread alert"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: "var(--ci-accent)" }}
                      />
                    ) : null}
                    <span
                      className="truncate text-xs font-semibold"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {alert.title}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: badge.bg,
                        color: badge.text,
                      }}
                    >
                      {badge.label}
                    </span>
                    <span
                      className="rounded-md border px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        borderColor: "var(--ci-border)",
                        backgroundColor: alert.isUnread
                          ? "var(--ci-accent-soft)"
                          : "var(--ci-subtle)",
                        color: alert.isUnread
                          ? "var(--ci-accent)"
                          : "var(--ci-text-secondary)",
                      }}
                    >
                      {alert.isUnread
                        ? "Unread"
                        : alert.status === "RESOLVED"
                          ? "Resolved"
                          : alert.status === "FALSE_POSITIVE"
                            ? "Cleared"
                            : "Read"}
                    </span>
                  </div>
                </div>

                <p
                  className="line-clamp-1 text-xs"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  {alert.shortReason}
                </p>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  <span className="font-medium" style={{ color: "var(--ci-text)" }}>
                    {alert.customerName}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    <span>{formatDateTime(alert.createdAt)}</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
