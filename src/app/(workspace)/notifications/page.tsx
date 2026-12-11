"use client";

import * as React from "react";
import Link from "next/link";
import {
  BellRing,
  CheckCheck,
  ExternalLink,
  Network,
  Radio,
} from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import {
  connectAlertSocket,
  fetchAlerts,
  getRealtimeAlertStatus,
  updateAlertStatusRemote,
  type RealtimeStatusInfo,
} from "@/services/notifications";
import type { AlertItem, AlertStatus, RiskLevel } from "@/types/risk";

const PRIORITIES: Array<RiskLevel | "all"> = [
  "all",
  "critical",
  "high",
  "medium",
  "low",
];

export default function NotificationsPage() {
  const { user, appPrefs } = useAuth();
  const [alerts, setAlerts] = React.useState<AlertItem[]>([]);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = React.useState<RiskLevel | "all">("all");
  const [readFilter, setReadFilter] = React.useState<"all" | "unread" | "read">("all");

  const [realtimeStatus, setRealtimeStatus] =
    React.useState<RealtimeStatusInfo>(() => getRealtimeAlertStatus());
  const [actionError, setActionError] = React.useState<string | null>(null);

  const loadAlerts = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchAlerts();
      setAlerts(result.items);
      setIsSynthetic(result.isSynthetic);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load notifications.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void fetchAlerts()
      .then((result) => {
        if (active) {
          setAlerts(result.items);
          setIsSynthetic(result.isSynthetic);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load notifications.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    return connectAlertSocket({
      onStatusChange: setRealtimeStatus,
      onAlertCreated: (incoming) => {
        setAlerts((prev) =>
          prev.some((a) => a.id === incoming.id) ? prev : [incoming, ...prev],
        );
        setIsSynthetic(false);
      },
      onAlertUpdated: (updated) => {
        setAlerts((prev) =>
          prev.map((a) => (a.id === updated.id ? updated : a)),
        );
      },
    });
  }, []);

  async function changeStatus(alertId: string, nextStatus: AlertStatus) {
    setActionError(null);
    const previous = alerts;
    setAlerts((prev) =>
      prev.map((item) =>
        item.id === alertId ? { ...item, status: nextStatus } : item,
      ),
    );
    try {
      await updateAlertStatusRemote(alertId, nextStatus);
    } catch (err) {
      setAlerts(previous);
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to update alert status on backend.",
      );
    }
  }

  async function markAllRead() {
    setActionError(null);
    const previous = alerts;
    const unreadIds = alerts
      .filter((a) => a.status === "unread")
      .map((a) => a.id);

    setAlerts((prev) =>
      prev.map((item) =>
        item.status === "unread" ? { ...item, status: "acknowledged" } : item,
      ),
    );

    try {
      await Promise.all(
        unreadIds.map((id) => updateAlertStatusRemote(id, "acknowledged")),
      );
    } catch (err) {
      setAlerts(previous);
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to acknowledge all alerts on backend.",
      );
    }
  }

  const filteredAlerts = React.useMemo(() => {
    return alerts.filter((alert) => {
      if (priorityFilter !== "all" && alert.severity !== priorityFilter) {
        return false;
      }
      if (readFilter === "unread" && alert.status !== "unread") {
        return false;
      }
      if (readFilter === "read" && alert.status === "unread") {
        return false;
      }
      return true;
    });
  }, [alerts, priorityFilter, readFilter]);

  const unreadCount = alerts.filter((a) => a.status === "unread").length;
  const canInvestigate = user.role === "Admin" || user.role === "Investigator";

  if (loading) {
    return <LoadingState title="Loading notifications centre..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadAlerts()} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications Centre"
        description="Prioritized fraud alerts with read status tracking and investigation handoff."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={unreadCount > 0 ? "critical" : "success"}>
              {unreadCount} unread
            </Badge>
            {isSynthetic && appPrefs.showSyntheticBadges ? (
              <SyntheticDataBadge />
            ) : null}
          </div>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void markAllRead()}
            disabled={unreadCount === 0}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>Mark All Read</span>
          </Button>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {PRIORITIES.map((priority) => (
              <Button
                key={priority}
                size="sm"
                variant={priorityFilter === priority ? "default" : "outline"}
                onClick={() => setPriorityFilter(priority)}
                className="capitalize"
              >
                {priority === "all" ? "All Priorities" : priority}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={readFilter}
              onChange={(e) =>
                setReadFilter(e.target.value as "all" | "unread" | "read")
              }
              aria-label="Filter by read status"
              className="h-8 rounded-lg border border-rp-border bg-rp-bg px-2.5 text-xs text-rp-text"
            >
              <option value="all">All Statuses</option>
              <option value="unread">Unread Only</option>
              <option value="read">Read / Processed</option>
            </select>

            <Badge
              variant={
                realtimeStatus.state === "connected"
                  ? "success"
                  : realtimeStatus.state === "ready_for_socket_io"
                    ? "info"
                    : "neutral"
              }
              className="gap-1.5"
            >
              <Radio className="h-3 w-3" />
              <span>{realtimeStatus.label}</span>
            </Badge>
          </div>
        </CardContent>
      </Card>

      {actionError ? (
        <div
          role="alert"
          className="rounded-lg border border-rp-critical/40 bg-rp-critical/10 p-3 text-xs text-red-200"
        >
          {actionError}
        </div>
      ) : null}

      {filteredAlerts.length === 0 ? (
        <EmptyState
          title="No alerts match the current filters"
          description="Try switching priority categories or clearing the unread filter."
        />
      ) : (
        <div className="space-y-3">
          {filteredAlerts.map((alert) => {
            const isUnread = alert.status === "unread";
            return (
              <Card
                key={alert.id}
                className={
                  isUnread
                    ? "border-rp-primary/50 bg-rp-card"
                    : "border-rp-border bg-rp-card/70"
                }
              >
                <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {isUnread ? (
                        <BellRing className="h-4 w-4 text-rp-primary" />
                      ) : null}
                      <RiskBadge level={alert.severity} />
                      <StatusBadge status={alert.status} />
                      <Badge variant="neutral" className="font-mono text-[11px]">
                        {alert.id}
                      </Badge>
                      <Badge variant="neutral" className="capitalize">
                        {alert.sourceModule.replace("-", " ")}
                      </Badge>
                      <span className="text-xs text-rp-text-muted">
                        {new Date(alert.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-rp-text">
                        {alert.title}
                      </p>
                      <p className="mt-1 text-xs text-rp-text-secondary">
                        {alert.description}
                      </p>
                    </div>

                    {alert.indicators && alert.indicators.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {alert.indicators.map((ind) => (
                          <span
                            key={ind}
                            className="rounded-md border border-rp-border bg-rp-sidebar px-2 py-0.5 text-[11px] text-rp-text-secondary"
                          >
                            {ind}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    {alert.status === "unread" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void changeStatus(alert.id, "acknowledged")}
                      >
                        Mark Read
                      </Button>
                    ) : null}
                    {alert.status !== "resolved" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void changeStatus(alert.id, "resolved")}
                      >
                        Resolve
                      </Button>
                    ) : null}
                    {alert.customerId ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/customers/${alert.customerId}`}>
                          <span>Customer</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </Button>
                    ) : null}
                    {canInvestigate && alert.investigationId ? (
                      <Button asChild size="sm">
                        <Link
                          href={`/fraud-intelligence?investigationId=${encodeURIComponent(alert.investigationId)}&customerId=${encodeURIComponent(alert.customerId ?? "")}`}
                        >
                          <Network className="h-3.5 w-3.5" />
                          <span>Investigate</span>
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
