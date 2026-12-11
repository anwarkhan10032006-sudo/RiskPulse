"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Clock,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { DashboardCharts, KpiCard } from "@/features/dashboard";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/features/auth";
import { connectAlertSocket } from "@/lib/socket";
import { fetchDashboardOverview } from "@/services/api/riskpulse";
import type { DashboardOverviewData } from "@/types/risk";

export default function DashboardPage() {
  const { user, isAuthenticated, appPrefs } = useAuth();
  const [data, setData] = React.useState<DashboardOverviewData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadDashboard = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await fetchDashboardOverview();
      setData(overview);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load overview.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void fetchDashboardOverview()
      .then((overview) => {
        if (!active) return;
        setData(overview);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load overview.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Honor user-configured dashboard auto-refresh interval from Settings
  React.useEffect(() => {
    if (!isAuthenticated || appPrefs.autoRefreshSeconds <= 0) return;
    const intervalMs = appPrefs.autoRefreshSeconds * 1000;
    const timer = window.setInterval(() => {
      void fetchDashboardOverview()
        .then((overview) => {
          setData(overview);
          setError(null);
        })
        .catch(() => {
          // Keep current overview visible on transient background poll failure
        });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isAuthenticated, appPrefs.autoRefreshSeconds]);

  React.useEffect(() => {
    if (!isAuthenticated) return;
    const disconnect = connectAlertSocket({
      onStatusChange: () => {},
      onAlertCreated: () => void loadDashboard(),
      onAlertUpdated: () => void loadDashboard(),
    });
    return () => disconnect();
  }, [isAuthenticated, loadDashboard]);

  if (loading && !data) {
    return <LoadingState title="Loading overview..." />;
  }

  if (error && !data) {
    return <ErrorState message={error} onRetry={() => void loadDashboard()} />;
  }

  if (!data) {
    return null;
  }

  const canAccessInvestigations =
    user.role === "Admin" || user.role === "Investigator";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Monitor customers, transactions, and risk alerts in real time."
        actions={
          <>
            <span
              className="hidden items-center rounded-lg border border-rp-border bg-rp-card px-2.5 py-1 text-[11px] font-medium text-rp-text-secondary sm:inline-flex"
              data-testid="dashboard-auto-refresh-badge"
            >
              Auto-refresh:{" "}
              {appPrefs.autoRefreshSeconds === 0
                ? "Off"
                : appPrefs.autoRefreshSeconds >= 60
                  ? `${appPrefs.autoRefreshSeconds / 60}m`
                  : `${appPrefs.autoRefreshSeconds}s`}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadDashboard()}
              disabled={loading}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </Button>
            <Button asChild size="sm">
              <Link href="/customers">
                <span>View Customers</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Customers"
          value={data.kpis.totalCustomersMonitored.toLocaleString()}
          sublabel="Monitored accounts"
          icon={Users}
          tone="default"
        />
        <KpiCard
          label="Transactions"
          value={data.kpis.totalTransactionsMonitored.toLocaleString()}
          sublabel="Checked over the last 7 days"
          icon={Activity}
          tone="success"
        />
        <KpiCard
          label="Flagged Activity"
          value={data.kpis.suspiciousActivitiesDetected.toLocaleString()}
          sublabel="Needs team review"
          icon={ShieldAlert}
          tone="warning"
        />
        <KpiCard
          label="High Priority Alerts"
          value={data.kpis.criticalAndHighAlerts.toLocaleString()}
          sublabel="Open alerts requiring action"
          icon={AlertOctagon}
          tone="critical"
        />
      </section>

      <section className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>Overall Risk Index</CardTitle>
              <CardDescription>
                Current risk score across monitored accounts
              </CardDescription>
            </div>
            <RiskBadge
              level={data.kpis.overallRiskLevel}
              score={data.kpis.overallRiskIndex}
            />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-600 transition-all"
                style={{
                  width: `${Math.min(100, Math.max(4, data.kpis.overallRiskIndex))}%`,
                }}
              />
            </div>
            <p className="text-xs text-slate-500">
              Higher scores indicate unusual activity that should be reviewed by
              an analyst or investigator.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Review Summary</CardTitle>
            <CardDescription>Current team workload</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-500">Avg Review</p>
              <p className="mt-1 flex items-center gap-1 text-base font-bold text-slate-900">
                <Clock className="h-3.5 w-3.5 text-indigo-600" />
                <span>{data.detectionStats.avgTriageMinutes}m</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-500">Resolved (24h)</p>
              <p className="mt-1 text-base font-bold text-emerald-600">
                {data.detectionStats.alertsResolved24h}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-500">Open Cases</p>
              <p className="mt-1 text-base font-bold text-amber-600">
                {data.detectionStats.escalatedCases}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-500">Channels</p>
              <p className="mt-1 text-base font-bold text-slate-900">
                {data.detectionStats.monitoredChannels}
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      <DashboardCharts
        transactionTrends={data.transactionTrends}
        riskDistribution={data.riskDistribution}
      />

      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Alerts</CardTitle>
              <CardDescription>Latest items needing attention</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/notifications">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentAlerts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-rp-border p-6 text-center text-xs text-rp-text-secondary">
                No active alerts right now.
              </p>
            ) : (
              data.recentAlerts.slice(0, 5).map((alert) => (
                <div
                  key={alert.id}
                  className="flex flex-col gap-3 rounded-xl border border-rp-border bg-rp-card-elevated/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <RiskBadge level={alert.severity} />
                      <StatusBadge status={alert.status} />
                      {typeof alert.riskScore === "number" ? (
                        <span className="rounded-full border border-rp-border bg-rp-card px-2 py-0.5 text-[11px] font-medium tabular-nums text-rp-text-secondary">
                          Risk {alert.riskScore}/100
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-sm font-semibold text-rp-text">
                      {alert.title}
                    </p>
                    <p className="line-clamp-1 text-xs text-rp-text-secondary">
                      {alert.description}
                    </p>
                    <p className="truncate text-[11px] font-medium text-rp-text-muted">
                      {alert.customerName ?? "Account Alert"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link
                        href={`/notifications?alertId=${encodeURIComponent(alert.id)}`}
                      >
                        Inspect
                      </Link>
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Active Cases</CardTitle>
              <CardDescription>Open investigations</CardDescription>
            </div>
            {canAccessInvestigations ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/fraud-intelligence">View all</Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentInvestigations.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No open cases right now.
              </p>
            ) : (
              data.recentInvestigations.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-600">
                        {item.caseId}
                      </span>
                      <RiskBadge level={item.severity} />
                      <Badge variant="neutral" className="capitalize">
                        {item.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="truncate text-sm font-medium text-slate-900">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {item.customerName} · {item.assignee}
                    </p>
                  </div>
                  {canAccessInvestigations ? (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                    >
                      <Link
                        href={`/fraud-intelligence?investigationId=${encodeURIComponent(item.caseId)}&customerId=${encodeURIComponent(item.customerId)}`}
                      >
                        Open
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                    >
                      <Link href={`/customers/${item.customerId}`}>View</Link>
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
