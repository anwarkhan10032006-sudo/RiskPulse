"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellRing,
  Briefcase,
  CheckCheck,
  Download,
  ExternalLink,
  Network,
  Radio,
  Search,
  ShieldAlert,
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { fetchCaseAssignees } from "@/features/investigation/services/investigationApi";
import {
  assignAlertRemote,
  connectAlertSocket,
  convertAlertToCaseRemote,
  escalateAlertRemote,
  fetchAlerts,
  getRealtimeAlertStatus,
  updateAlertStatusRemote,
  type LiveTransactionStreamItem,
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

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function NotificationsPage() {
  const router = useRouter();
  const { user, appPrefs } = useAuth();
  const [alerts, setAlerts] = React.useState<AlertItem[]>([]);
  const [assignees, setAssignees] = React.useState<
    Array<{ id: string; name: string; role: string }>
  >([]);
  const [liveTransactions, setLiveTransactions] = React.useState<
    LiveTransactionStreamItem[]
  >([]);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState("");
  const [priorityFilter, setPriorityFilter] = React.useState<RiskLevel | "all">(
    "all",
  );
  const [readFilter, setReadFilter] = React.useState<"all" | "unread" | "read">(
    "all",
  );
  const [groupByCustomer, setGroupByCustomer] = React.useState(false);

  const [realtimeStatus, setRealtimeStatus] =
    React.useState<RealtimeStatusInfo>(() => getRealtimeAlertStatus());
  const [actionMessage, setActionMessage] = React.useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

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
            err instanceof Error
              ? err.message
              : "Failed to load notifications.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    void fetchCaseAssignees()
      .then((list) => {
        if (active) setAssignees(list);
      })
      .catch(() => {});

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
      onTransactionCreated: (tx) => {
        setLiveTransactions((prev) => [tx, ...prev].slice(0, 8));
      },
    });
  }, []);

  async function changeStatus(alertId: string, nextStatus: AlertStatus) {
    setActionMessage(null);
    const previous = alerts;
    setAlerts((prev) =>
      prev.map((item) =>
        item.id === alertId ? { ...item, status: nextStatus } : item,
      ),
    );
    try {
      await updateAlertStatusRemote(alertId, nextStatus);
      setActionMessage({
        type: "success",
        text: `Alert updated to ${nextStatus}.`,
      });
    } catch (err) {
      setAlerts(previous);
      setActionMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to update alert status on backend.",
      });
    }
  }

  async function handleAssign(alertId: string, assignedToId: string | null) {
    setActionMessage(null);
    try {
      await assignAlertRemote(alertId, assignedToId);
      const assigneeObj = assignees.find((a) => a.id === assignedToId);
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? {
                ...a,
                assignedToId,
                assignedToName: assigneeObj?.name ?? null,
              }
            : a,
        ),
      );
      setActionMessage({
        type: "success",
        text: assignedToId
          ? `Alert assigned to ${assigneeObj?.name ?? "staff"}.`
          : "Alert unassigned.",
      });
    } catch (err) {
      setActionMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to assign alert.",
      });
    }
  }

  async function handleEscalate(alertId: string) {
    setActionMessage(null);
    try {
      await escalateAlertRemote(
        alertId,
        `Escalated by ${user.name || "Analyst"} for urgent review`,
      );
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? {
                ...a,
                status: "investigating",
                escalatedAt: new Date().toISOString(),
              }
            : a,
        ),
      );
      setActionMessage({
        type: "success",
        text: "Alert escalated to priority investigation queue.",
      });
    } catch (err) {
      setActionMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to escalate alert.",
      });
    }
  }

  async function handleConvertToCase(alertId: string) {
    setActionMessage(null);
    try {
      const res = await convertAlertToCaseRemote(alertId);
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? {
                ...a,
                status: "investigating",
                convertedCaseId: res.caseId,
                investigationId: res.caseNumber,
              }
            : a,
        ),
      );
      setActionMessage({
        type: "success",
        text: `Converted alert to Investigation Case ${res.caseNumber}.`,
      });
    } catch (err) {
      setActionMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Failed to convert alert to case.",
      });
    }
  }

  async function markAllRead() {
    setActionMessage(null);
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
      setActionMessage({
        type: "success",
        text: `Acknowledged ${unreadIds.length} alert(s).`,
      });
    } catch (err) {
      setAlerts(previous);
      setActionMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to acknowledge all alerts on backend.",
      });
    }
  }

  const filteredAlerts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = alerts.filter((alert) => {
      if (priorityFilter !== "all" && alert.severity !== priorityFilter) {
        return false;
      }
      if (readFilter === "unread" && alert.status !== "unread") {
        return false;
      }
      if (readFilter === "read" && alert.status === "unread") {
        return false;
      }
      if (q) {
        const hay = `${alert.title} ${alert.description} ${alert.customerName ?? ""} ${alert.customerId ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!groupByCustomer) return list;

    const seenCustomer = new Set<string>();
    const grouped: AlertItem[] = [];
    for (const a of list) {
      const key = a.customerId ?? a.id;
      if (!seenCustomer.has(key)) {
        seenCustomer.add(key);
        const sameCount = list.filter(
          (x) => (x.customerId ?? x.id) === key,
        ).length;
        grouped.push({
          ...a,
          occurrenceCount: Math.max(a.occurrenceCount ?? 1, sameCount),
        });
      }
    }
    return grouped;
  }, [alerts, priorityFilter, readFilter, searchQuery, groupByCustomer]);

  const unreadCount = alerts.filter((a) => a.status === "unread").length;
  const criticalCount = alerts.filter(
    (a) => a.severity === "critical" && a.status !== "resolved",
  ).length;
  const alertsTodayCount = alerts.filter((a) => {
    const d = new Date(a.createdAt);
    const now = new Date();
    return (
      d.getUTCFullYear() === now.getUTCFullYear() &&
      d.getUTCMonth() === now.getUTCMonth() &&
      d.getUTCDate() === now.getUTCDate()
    );
  }).length;

  const priorityQueue = alerts
    .filter(
      (a) =>
        (a.severity === "critical" || a.severity === "high") &&
        a.status !== "resolved",
    )
    .slice(0, 6);

  const canInvestigate = user.role === "Admin" || user.role === "Investigator";

  if (loading) {
    return <LoadingState title="Loading Real-Time Alert Centre..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadAlerts()} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Real-Time Alert Centre"
        description="Prioritized fraud alerts, deduplicated queues, live transaction telemetry, and one-click case conversion."
        badge={
          <div className="flex flex-wrap items-center gap-2">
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
            {isSynthetic && appPrefs.showSyntheticBadges ? (
              <SyntheticDataBadge />
            ) : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                triggerDownload(
                  `riskpulse-alerts-${Date.now()}.json`,
                  JSON.stringify(filteredAlerts, null, 2),
                  "application/json",
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Alerts</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void markAllRead()}
              disabled={unreadCount === 0}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark All Read</span>
            </Button>
          </div>
        }
      />

      {/* Top 4 KPI Summary Strip matching Reference Image 2 */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-rp-text-secondary">Total Alerts</p>
              <p className="mt-1 text-2xl font-bold text-rp-text">
                {alerts.length}
              </p>
            </div>
            <Bell className="h-5 w-5 text-rp-primary" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-rp-text-secondary">Unread Queue</p>
              <p className="mt-1 text-2xl font-bold text-amber-400">
                {unreadCount}
              </p>
            </div>
            <BellRing className="h-5 w-5 text-rp-warning" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-rp-text-secondary">Critical Active</p>
              <p className="mt-1 text-2xl font-bold text-rp-critical">
                {criticalCount}
              </p>
            </div>
            <ShieldAlert className="h-5 w-5 text-rp-critical" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-rp-text-secondary">Alerts Today</p>
              <p className="mt-1 text-2xl font-bold text-emerald-400">
                {alertsTodayCount}
              </p>
            </div>
            <Activity className="h-5 w-5 text-rp-success" />
          </CardContent>
        </Card>
      </div>

      {/* Priority Queue - Immediate Attention Required (Reference Image 2) */}
      {priorityQueue.length > 0 ? (
        <Card>
          <CardHeader className="border-b border-rp-border pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <AlertTriangle className="h-4 w-4 text-rp-critical" />
                <span>Priority Queue — Immediate Attention Required</span>
              </CardTitle>
              <Badge variant="critical">
                {priorityQueue.length} High/Critical
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 pt-4 md:grid-cols-2 lg:grid-cols-3">
            {priorityQueue.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-lg border border-rp-critical/35 bg-[#12192b] p-3 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <RiskBadge level={item.severity} score={item.riskScore} />
                    <span className="text-[10px] text-rp-text-muted">
                      {new Date(item.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="font-semibold text-rp-text">{item.title}</p>
                  <p className="line-clamp-2 text-[11px] text-rp-text-secondary">
                    {item.description}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {canInvestigate && !item.isSynthetic ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => void handleConvertToCase(item.id)}
                    >
                      <Briefcase className="h-3 w-3" />
                      <span>
                        {item.investigationId ? item.investigationId : "Create Case"}
                      </span>
                    </Button>
                  ) : null}
                  {item.customerId ? (
                    <Button asChild size="sm" variant="secondary" className="h-7 text-[11px]">
                      <Link
                        href={`/customers/${encodeURIComponent(item.customerId)}`}
                      >
                        Inspect Customer
                      </Link>
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Main Split: Filterable Alert Feed + Quick Actions & Live Stream */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-rp-text-muted" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search alert title, customer ID, or rule..."
                    className="pl-8 text-xs"
                  />
                </div>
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
                  <option value="read">Processed / Resolved</option>
                </select>
                <Button
                  size="sm"
                  variant={groupByCustomer ? "default" : "outline"}
                  className="h-8 text-xs"
                  onClick={() => setGroupByCustomer((g) => !g)}
                >
                  {groupByCustomer ? "Grouped by Customer" : "Group by Customer"}
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {PRIORITIES.map((priority) => (
                  <Button
                    key={priority}
                    size="sm"
                    variant={priorityFilter === priority ? "default" : "outline"}
                    onClick={() => setPriorityFilter(priority)}
                    className="h-7 capitalize text-xs"
                  >
                    {priority === "all"
                      ? `All (${alerts.length})`
                      : `${priority} (${alerts.filter((a) => a.severity === priority).length})`}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          {actionMessage ? (
            <div
              role="status"
              className={
                actionMessage.type === "error"
                  ? "rounded-lg border border-rp-critical/40 bg-rp-critical/10 px-4 py-2.5 text-xs text-rp-critical"
                  : "rounded-lg border border-rp-success/40 bg-rp-success/10 px-4 py-2.5 text-xs text-emerald-300"
              }
            >
              {actionMessage.text}
            </div>
          ) : null}

          {filteredAlerts.length === 0 ? (
            <EmptyState
              title="No matching alerts"
              description="No fraud alerts match the selected priority, search, or read filters."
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
                        ? "border-rp-primary/40 bg-rp-card"
                        : "border-rp-border bg-rp-card/70"
                    }
                  >
                    <CardContent className="space-y-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <RiskBadge
                              level={alert.severity}
                              score={alert.riskScore}
                            />
                            <StatusBadge status={alert.status} />
                            {(alert.occurrenceCount ?? 1) > 1 ? (
                              <Badge variant="warning">
                                {alert.occurrenceCount} grouped hits
                              </Badge>
                            ) : null}
                            {alert.assignedToName ? (
                              <Badge variant="info">
                                Assigned: {alert.assignedToName}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-sm font-semibold text-rp-text">
                            {alert.title}
                          </p>
                          <p className="text-xs text-rp-text-secondary">
                            {alert.description}
                          </p>
                        </div>

                        <span className="text-[11px] text-rp-text-muted">
                          {new Date(alert.createdAt).toLocaleString()}
                        </span>
                      </div>

                      {alert.indicators && alert.indicators.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {alert.indicators.map((ind) => (
                            <Badge key={ind} variant="neutral">
                              {ind}
                            </Badge>
                          ))}
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rp-border pt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {alert.status !== "resolved" ? (
                            <>
                              {alert.status === "unread" ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() =>
                                    void changeStatus(alert.id, "acknowledged")
                                  }
                                >
                                  Acknowledge
                                </Button>
                              ) : null}
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => void handleEscalate(alert.id)}
                              >
                                Escalate
                              </Button>
                              {canInvestigate ? (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() =>
                                    void changeStatus(alert.id, "resolved")
                                  }
                                >
                                  Resolve
                                </Button>
                              ) : null}
                            </>
                          ) : null}

                          {canInvestigate && !alert.isSynthetic ? (
                            <select
                              aria-label={`Assign alert ${alert.id}`}
                              value={alert.assignedToId ?? ""}
                              onChange={(e) =>
                                void handleAssign(
                                  alert.id,
                                  e.target.value || null,
                                )
                              }
                              className="h-7 rounded-md border border-rp-border bg-rp-sidebar px-2 text-[11px] text-rp-text"
                            >
                              <option value="">Assign...</option>
                              {assignees.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name}
                                </option>
                              ))}
                            </select>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {alert.customerId ? (
                            <Button
                              asChild
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs"
                            >
                              <Link
                                href={`/customers/${encodeURIComponent(alert.customerId)}`}
                              >
                                <span>{alert.customerName ?? alert.customerId}</span>
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            </Button>
                          ) : null}

                          {canInvestigate && !alert.isSynthetic ? (
                            <Button
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() => void handleConvertToCase(alert.id)}
                            >
                              <Network className="h-3 w-3" />
                              <span>
                                {alert.investigationId
                                  ? `Case ${alert.investigationId}`
                                  : "Convert to Case"}
                              </span>
                            </Button>
                          ) : canInvestigate && alert.investigationId ? (
                            <Button asChild size="sm" className="h-7 text-xs">
                              <Link
                                href={`/fraud-intelligence?investigationId=${encodeURIComponent(alert.investigationId)}`}
                              >
                                <span>Open {alert.investigationId}</span>
                              </Link>
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Quick Actions + Live Transaction Stream */}
        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader className="border-b border-rp-border pb-3">
              <CardTitle className="text-sm">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-4">
              <Button
                className="w-full justify-between"
                variant="outline"
                size="sm"
                onClick={() => void loadAlerts()}
              >
                <span>Refresh Live Alert Queue</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                className="w-full justify-between"
                variant="outline"
                size="sm"
                onClick={() => router.push("/fraud-network")}
              >
                <span>Inspect Fraud Network Graph</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                className="w-full justify-between"
                variant="outline"
                size="sm"
                onClick={() => router.push("/simulator")}
              >
                <span>Run Attack Simulator</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                className="w-full justify-between"
                variant="outline"
                size="sm"
                onClick={() =>
                  triggerDownload(
                    `riskpulse-alerts-${Date.now()}.csv`,
                    [
                      "id,severity,status,riskScore,customerId,title,createdAt",
                      ...filteredAlerts.map((a) =>
                        [
                          a.id,
                          a.severity,
                          a.status,
                          a.riskScore ?? "",
                          a.customerId ?? "",
                          `"${a.title.replace(/"/g, '""')}"`,
                          a.createdAt,
                        ].join(","),
                      ),
                    ].join("\n"),
                    "text/csv",
                  )
                }
              >
                <span>Export CSV Compliance Log</span>
                <Download className="h-3.5 w-3.5" />
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-rp-border pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Activity className="h-4 w-4 text-rp-primary" />
                <span>Live Transaction Event Stream</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pt-4 text-xs">
              {liveTransactions.length === 0 ? (
                <p className="text-rp-text-secondary">
                  Listening on Socket.IO (`transaction:created`) for incoming
                  evaluated transactions. Submit a transaction or replay a live
                  stream to observe real-time scoring.
                </p>
              ) : (
                liveTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-md border border-rp-border bg-rp-sidebar/60 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-rp-text">
                        {tx.currency} {tx.amount.toLocaleString()} ({tx.channel})
                      </span>
                      <Badge
                        variant={
                          (tx.riskScore ?? 0) >= 60 ? "critical" : "success"
                        }
                      >
                        {Math.round(tx.riskScore ?? 0)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[10px] text-rp-text-muted">
                      {tx.customer?.fullName ?? tx.customerId} · {tx.status} ·{" "}
                      {new Date(tx.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
