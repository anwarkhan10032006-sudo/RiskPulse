"use client";

import * as React from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  HardDrive,
  Info,
  RefreshCw,
  Shield,
  Sliders,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/services/api/client";

interface AnalyticsOverviewDto {
  groundTruthMetrics: {
    labeledSamples: number;
    truePositives: number;
    falsePositives: number;
    precision: number | null;
    falsePositiveRate: number | null;
    recall: number | null;
    recallNote: string;
    precisionNote: string;
  };
  operationalMetrics: {
    totalCustomers: number;
    flaggedCustomers: number;
    totalAlerts: number;
    resolvedAlerts: number;
    alertResolutionRatePct: number | null;
    avgCaseResolutionHours: number | null;
    avgDetectionLatencyMs: number | null;
    p95DetectionLatencyMs: number | null;
    latencySampleCount: number;
    storedRelationshipEdges: number;
    networkSnapshotsArchived: number;
  };
  scoreDistribution: Record<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL", number>;
  patternFrequency: Array<{ patternCode: string; count: number }>;
  modelDrift: {
    sampleCount: number;
    recentMeanScore: number | null;
    baselineMeanScore: number | null;
    driftDelta: number | null;
    status: string;
  };
}

interface RiskRuleItem {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string;
  weight: number;
  threshold: number;
  enabled: boolean;
  version: string;
  hitCount: number;
  falsePositiveCount: number;
}

interface RiskEngineConfigDto {
  config: {
    modelUsed: string;
    modelVersion: string;
    alertThreshold: number;
    flagThreshold: number;
    blockThreshold: number;
  };
  rules: RiskRuleItem[];
  patternLibrary: Array<{
    id: string;
    name: string;
    signals: string[];
    description: string;
  }>;
}

interface DeviceClustersDto {
  devices: Array<{
    deviceId: string;
    fingerprintHash: string;
    deviceName: string | null;
    os: string | null;
    browser: string | null;
    isTrusted: boolean;
    hasCryptographicIdentity: boolean;
    cryptographicAlgorithm: string | null;
    identityModeNote: string;
    reputationScore: number;
    reuseDetected: boolean;
    linkedCustomerCount: number;
  }>;
  sharedClusters: Array<{
    fingerprintHash: string;
    customerCount: number;
    customers: Array<{ externalId: string; fullName: string; riskLevel: string }>;
  }>;
  privacyAndSecurityNote: string;
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const [analytics, setAnalytics] = React.useState<AnalyticsOverviewDto | null>(
    null,
  );
  const [engineCfg, setEngineCfg] = React.useState<RiskEngineConfigDto | null>(
    null,
  );
  const [deviceClusters, setDeviceClusters] =
    React.useState<DeviceClustersDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [savingCode, setSavingCode] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  const canModifyRules = user.role === "Admin" || user.role === "Investigator";

  React.useEffect(() => {
    let active = true;
    void Promise.all([
      apiClient.get<AnalyticsOverviewDto>("/analytics/overview"),
      apiClient.get<RiskEngineConfigDto>("/risk-engine/config"),
      apiClient.get<DeviceClustersDto>("/devices/clusters/overview"),
    ])
      .then(([anRes, cfgRes, devRes]) => {
        if (!active) return;
        setAnalytics(anRes.data);
        setEngineCfg(cfgRes.data);
        setDeviceClusters(devRes.data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load advanced analytics.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const toggleRuleEnabled = async (rule: RiskRuleItem) => {
    setSavingCode(rule.code);
    try {
      await apiClient.patch(
        `/risk-engine/rules/${encodeURIComponent(rule.code)}`,
        { enabled: !rule.enabled },
      );
      setEngineCfg((prev) =>
        prev
          ? {
              ...prev,
              rules: prev.rules.map((r) =>
                r.code === rule.code ? { ...r, enabled: !r.enabled } : r,
              ),
            }
          : prev,
      );
    } finally {
      setSavingCode(null);
    }
  };

  if (loading) {
    return <LoadingState title="Loading Advanced Fraud Analytics & Engine Metrics..." />;
  }

  if (error || !analytics) {
    return (
      <ErrorState
        message={error ?? "Unable to load analytics"}
        onRetry={() => {
          setLoading(true);
          setRefreshTick((t) => t + 1);
        }}
      />
    );
  }

  const distChart = [
    { tier: "LOW", count: analytics.scoreDistribution.LOW },
    { tier: "MEDIUM", count: analytics.scoreDistribution.MEDIUM },
    { tier: "HIGH", count: analytics.scoreDistribution.HIGH },
    { tier: "CRITICAL", count: analytics.scoreDistribution.CRITICAL },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Advanced Fraud Analytics & Detection Engine"
        description="Honest ground-truth performance telemetry, model drift checks, device reputation clusters, and configurable detection rules."
        badge={
          engineCfg ? (
            <Badge variant="default">
              {engineCfg.config.modelUsed} v{engineCfg.config.modelVersion}
            </Badge>
          ) : null
        }
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setLoading(true);
              setRefreshTick((t) => t + 1);
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        }
      />

      {/* Ground Truth Metrics Disclosure */}
      <div className="flex items-start gap-2.5 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
        <div>
          <p className="text-rp-text">
            {analytics.groundTruthMetrics.precisionNote}
          </p>
          <p className="mt-0.5">{analytics.groundTruthMetrics.recallNote}</p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-rp-text-secondary">
              Precision (Ground-Truth)
            </p>
            <p className="mt-1 text-2xl font-bold text-rp-text">
              {analytics.groundTruthMetrics.precision !== null
                ? `${Math.round(analytics.groundTruthMetrics.precision * 100)}%`
                : "N/A (No Labels)"}
            </p>
            <p className="mt-1 text-[11px] text-rp-text-muted">
              TP: {analytics.groundTruthMetrics.truePositives} · FP:{" "}
              {analytics.groundTruthMetrics.falsePositives}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-rp-text-secondary">
              False-Positive Rate &amp; Recall
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-400">
              {analytics.groundTruthMetrics.falsePositiveRate !== null
                ? `${Math.round(analytics.groundTruthMetrics.falsePositiveRate * 100)}% FPR`
                : "N/A"}
            </p>
            <p className="mt-1 text-[11px] text-rp-text-muted">
              Recall: Cannot compute without external FN labels
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-rp-text-secondary">
              Avg / P95 Detection Latency
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-400">
              {analytics.operationalMetrics.avgDetectionLatencyMs !== null
                ? `${analytics.operationalMetrics.avgDetectionLatencyMs} ms`
                : "Pending samples"}
            </p>
            <p className="mt-1 text-[11px] text-rp-text-muted">
              P95:{" "}
              {analytics.operationalMetrics.p95DetectionLatencyMs !== null
                ? `${analytics.operationalMetrics.p95DetectionLatencyMs} ms`
                : "N/A"}{" "}
              ({analytics.operationalMetrics.latencySampleCount} runs)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-rp-text-secondary">
              Alert Resolution &amp; Model Drift
            </p>
            <p className="mt-1 text-2xl font-bold text-rp-text">
              {analytics.operationalMetrics.alertResolutionRatePct !== null
                ? `${analytics.operationalMetrics.alertResolutionRatePct}% resolved`
                : "0% resolved"}
            </p>
            <p className="mt-1 text-[11px] text-rp-text-muted">
              Drift status: {analytics.modelDrift.status}
              {analytics.modelDrift.driftDelta !== null
                ? ` (${analytics.modelDrift.driftDelta > 0 ? "+" : ""}${analytics.modelDrift.driftDelta} pts)`
                : ""}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Activity className="h-4 w-4 text-rp-primary" />
              <span>Customer Risk Distribution &amp; Migration Scope</span>
            </CardTitle>
            <CardDescription>
              {analytics.operationalMetrics.flaggedCustomers} of{" "}
              {analytics.operationalMetrics.totalCustomers} non-simulation
              customers currently flagged
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distChart}>
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" />
                  <XAxis dataKey="tier" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#172338",
                      borderColor: "#26354B",
                      borderRadius: 8,
                      color: "#F8FAFC",
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <AlertTriangle className="h-4 w-4 text-rp-warning" />
              <span>Fraud Signal / Pattern Frequency</span>
            </CardTitle>
            <CardDescription>
              Most frequently triggered detection rules across live assessments
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.patternFrequency}
                  layout="vertical"
                  margin={{ left: 40, right: 16 }}
                >
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" />
                  <XAxis type="number" stroke="#94A3B8" fontSize={11} />
                  <YAxis
                    type="category"
                    dataKey="patternCode"
                    stroke="#94A3B8"
                    fontSize={10}
                    width={150}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#172338",
                      borderColor: "#26354B",
                      borderRadius: 8,
                      color: "#F8FAFC",
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" fill="#F59E0B" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Configurable Risk Engine Rules */}
      {engineCfg ? (
        <Card>
          <CardHeader className="border-b border-rp-border pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sliders className="h-4 w-4 text-rp-primary" />
                  <span>
                    Configurable Detection Rules ({engineCfg.rules.length})
                  </span>
                </CardTitle>
                <CardDescription>
                  Thresholds — Alert: {engineCfg.config.alertThreshold} · Flag:{" "}
                  {engineCfg.config.flagThreshold} · Auto-Block:{" "}
                  {engineCfg.config.blockThreshold}
                </CardDescription>
              </div>
              <Badge variant="info">
                {engineCfg.rules.filter((r) => r.enabled).length} active rules
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-4 text-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-rp-border text-[11px] uppercase text-rp-text-secondary">
                    <th className="pb-2 pr-3">Rule</th>
                    <th className="pb-2 pr-3">Category</th>
                    <th className="pb-2 pr-3">Weight</th>
                    <th className="pb-2 pr-3">Hits / FP</th>
                    <th className="pb-2 pr-3">Status</th>
                    <th className="pb-2">Toggle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rp-border/60">
                  {engineCfg.rules.map((rule) => (
                    <tr key={rule.code}>
                      <td className="py-2 pr-3">
                        <p className="font-medium text-rp-text">{rule.name}</p>
                        <p className="font-mono text-[10px] text-rp-text-muted">
                          {rule.code}
                        </p>
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant="neutral">{rule.category}</Badge>
                      </td>
                      <td className="py-2 pr-3 font-mono">+{rule.weight} pts</td>
                      <td className="py-2 pr-3">
                        {rule.hitCount} hit / {rule.falsePositiveCount} FP
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant={rule.enabled ? "success" : "warning"}>
                          {rule.enabled ? "Enabled" : "Disabled"}
                        </Badge>
                      </td>
                      <td className="py-2">
                        {canModifyRules ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            disabled={savingCode === rule.code}
                            onClick={() => void toggleRuleEnabled(rule)}
                          >
                            {rule.enabled ? "Disable" : "Enable"}
                          </Button>
                        ) : (
                          <span className="text-rp-text-muted">Read-only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Cross-Customer Device Clusters & Cryptographic Distinction */}
      {deviceClusters ? (
        <Card>
          <CardHeader className="border-b border-rp-border pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <HardDrive className="h-4 w-4 text-rp-primary" />
              <span>
                Cross-Customer Device Reputation &amp; Cryptographic Identity
              </span>
            </CardTitle>
            <CardDescription>
              {deviceClusters.privacyAndSecurityNote}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 pt-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
            {deviceClusters.devices.slice(0, 6).map((dev) => (
              <div
                key={dev.deviceId}
                className="space-y-2 rounded-lg border border-rp-border bg-rp-sidebar/60 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-rp-text">
                    {dev.deviceName ?? "Device"}
                  </span>
                  <Badge
                    variant={
                      dev.hasCryptographicIdentity ? "success" : "warning"
                    }
                  >
                    {dev.hasCryptographicIdentity ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        {dev.cryptographicAlgorithm}
                      </span>
                    ) : (
                      "Fingerprint Only"
                    )}
                  </Badge>
                </div>
                <p className="font-mono text-[10px] text-rp-text-muted">
                  Ref: {dev.fingerprintHash}
                </p>
                <div className="flex items-center justify-between">
                  <span>Reputation: {dev.reputationScore}/100</span>
                  {dev.reuseDetected ? (
                    <Badge variant="critical">
                      <Shield className="mr-1 h-3 w-3" />
                      Reused ({dev.linkedCustomerCount} accts)
                    </Badge>
                  ) : (
                    <Badge variant="neutral">
                      <Cpu className="mr-1 h-3 w-3" />
                      Single Account
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
