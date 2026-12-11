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
import { DashboardCharts } from "@/features/dashboard";
import { KpiCard } from "@/features/dashboard";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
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
        err instanceof Error ? err.message : "Failed to load dashboard overview.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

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
    return <LoadingState title="Loading RiskPulse dashboard..." />;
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
        title="Main Dashboard"
        description="Real-time financial risk overview, suspicious activity telemetry, and alert triage."
        badge={
          data.isSynthetic && appPrefs.showSyntheticBadges ? (
            <SyntheticDataBadge />
          ) : null
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadDashboard()}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
            <Button asChild size="sm">
              <Link href="/reports">
                <span>View Reports</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Customers Monitored"
          value={data.kpis.totalCustomersMonitored.toLocaleString()}
          sublabel="Active accounts across onboarded channels"
          icon={Users}
          tone="default"
        />
        <KpiCard
          label="Total Transactions Monitored"
          value={data.kpis.totalTransactionsMonitored.toLocaleString()}
          sublabel="Evaluated over the rolling 7-day window"
          icon={Activity}
          tone="success"
        />
        <KpiCard
          label="Suspicious Activities Detected"
          value={data.kpis.suspiciousActivitiesDetected.toLocaleString()}
          sublabel="Flagged risk signals awaiting review"
          icon={ShieldAlert}
          tone="warning"
        />
        <KpiCard
          label="Critical & High-Risk Alerts"
          value={data.kpis.criticalAndHighAlerts.toLocaleString()}
          sublabel="Prioritized alerts requiring analyst triage"
          icon={AlertOctagon}
          tone="critical"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>Overall Fraud Risk Overview</CardTitle>
              <CardDescription>
                Composite risk indicator index across monitored financial channels
              </CardDescription>
            </div>
            <RiskBadge
              level={data.kpis.overallRiskLevel}
              score={data.kpis.overallRiskIndex}
            />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-rp-sidebar">
              <div
                className="h-full rounded-full bg-rp-warning transition-all"
                style={{ width: `${Math.min(100, data.kpis.overallRiskIndex)}%` }}
              />
            </div>
            <p className="text-xs text-rp-text-secondary">
              {data.kpis.detectionModelNote}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Fraud Detection Statistics</CardTitle>
            <CardDescription>Operational triage throughput</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/70 p-3">
              <p className="text-rp-text-muted">Avg Triage Time</p>
              <p className="mt-1 flex items-center gap-1 text-base font-semibold text-rp-text">
                <Clock className="h-3.5 w-3.5 text-rp-primary" />
                <span>{data.detectionStats.avgTriageMinutes}m</span>
              </p>
            </div>
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/70 p-3">
              <p className="text-rp-text-muted">Resolved (24h)</p>
              <p className="mt-1 text-base font-semibold text-rp-success">
                {data.detectionStats.alertsResolved24h}
              </p>
            </div>
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/70 p-3">
              <p className="text-rp-text-muted">Escalated Cases</p>
              <p className="mt-1 text-base font-semibold text-rp-warning">
                {data.detectionStats.escalatedCases}
              </p>
            </div>
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/70 p-3">
              <p className="text-rp-text-muted">Channels</p>
              <p className="mt-1 text-base font-semibold text-rp-text">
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

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Alerts</CardTitle>
              <CardDescription>
                Prioritized suspicious signals with direct customer & case handoff
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/notifications">All Alerts</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentAlerts.length === 0 ? (
              <p className="rounded-lg border border-dashed border-rp-border p-6 text-center text-xs text-rp-text-secondary">
                No alerts recorded yet. High-risk transactions (&ge;60) will appear here in real time.
              </p>
            ) : (
              data.recentAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex flex-col gap-2 rounded-lg border border-rp-border bg-rp-sidebar/60 p-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <RiskBadge level={alert.severity} />
                      <StatusBadge status={alert.status} />
                      <span className="font-mono text-[11px] text-rp-text-muted">
                        {alert.id.slice(0, 12)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-rp-text">{alert.title}</p>
                    <p className="text-xs text-rp-text-secondary">
                      {alert.customerName ? `${alert.customerName} (${alert.customerId})` : "System Alert"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {alert.customerId ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/customers/${alert.customerId}`}>Inspect</Link>
                      </Button>
                    ) : null}
                    {canAccessInvestigations && alert.investigationId ? (
                      <Button asChild variant="secondary" size="sm">
                        <Link
                          href={`/fraud-intelligence?investigationId=${encodeURIComponent(alert.investigationId)}&customerId=${encodeURIComponent(alert.customerId ?? "")}`}
                        >
                          Case
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Investigation Cases</CardTitle>
              <CardDescription>
                Active reviews and escalated fraud investigations
              </CardDescription>
            </div>
            {canAccessInvestigations ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/fraud-intelligence">Investigation Hub</Link>
              </Button>
            ) : (
              <Badge variant="neutral">Investigator/Admin View</Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentInvestigations.length === 0 ? (
              <p className="rounded-lg border border-dashed border-rp-border p-6 text-center text-xs text-rp-text-secondary">
                No active investigation cases yet.
              </p>
            ) : (
              data.recentInvestigations.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 rounded-lg border border-rp-border bg-rp-sidebar/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-rp-primary">
                        {item.caseId}
                      </span>
                      <RiskBadge level={item.severity} />
                      <Badge variant="neutral" className="capitalize">
                        {item.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-sm font-medium text-rp-text">{item.title}</p>
                    <p className="text-xs text-rp-text-secondary">
                      {item.customerName} ({item.customerId}) · {item.assignee}
                    </p>
                  </div>
                  {canAccessInvestigations ? (
                    <Button asChild variant="outline" size="sm" className="shrink-0">
                      <Link
                        href={`/fraud-intelligence?investigationId=${encodeURIComponent(item.caseId)}&customerId=${encodeURIComponent(item.customerId)}`}
                      >
                        Open Case
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild variant="outline" size="sm" className="shrink-0">
                      <Link href={`/customers/${item.customerId}`}>Customer</Link>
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
