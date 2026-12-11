"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Info, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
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
import { fetchMuleClusters } from "../../services/investigationApi";
import type { MuleClusterIndicator } from "../../types";
import { IndicatorList } from "../shared/IndicatorList";

interface MuleDetectionViewProps {
  initialCustomerId?: string;
  onOpenCase?: (caseId: string) => void;
}

export function MuleDetectionView({
  initialCustomerId,
  onOpenCase,
}: MuleDetectionViewProps) {
  const [clusters, setClusters] = React.useState<MuleClusterIndicator[]>([]);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    void fetchMuleClusters(initialCustomerId)
      .then((res) => {
        if (!active) return;
        setClusters(res.clusters);
        setIsSynthetic(res.isSynthetic);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to analyze pass-through flow patterns.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialCustomerId, refreshTick]);

  const chartData = React.useMemo(
    () =>
      clusters.map((c) => ({
        name: c.clusterId,
        fanIn: c.fanInCount,
        fanOut: c.fanOutCount,
        passThroughPct: Math.round(c.passThroughRatio * 100),
      })),
    [clusters],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isSynthetic ? <SyntheticDataBadge /> : null}
          <Badge variant="neutral">
            {clusters.length} flow pattern lead(s)
          </Badge>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setLoading(true);
            setRefreshTick((t) => t + 1);
          }}
          disabled={loading}
        >
          <RefreshCw
            className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"}
          />
          <span>Refresh Analysis</span>
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
        <span>
          Rapid pass-through and fan-in/fan-out patterns are{" "}
          <strong className="text-rp-text">investigation leads only</strong>.
          RiskPulse never labels a customer as a criminal or money mule and
          never automatically freezes accounts.
        </span>
      </div>

      {loading ? (
        <LoadingState
          title="Analyzing transaction flow patterns..."
          description="Evaluating fan-in/fan-out velocity and intermediary pass-through ratios."
        />
      ) : error ? (
        <ErrorState
          title="Unable to load flow pattern analysis"
          message={error}
          onRetry={() => {
            setLoading(true);
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : clusters.length === 0 ? (
        <EmptyState
          title="No suspicious pass-through leads"
          description="No rapid intermediary fund-movement clusters detected in the current dataset."
        />
      ) : (
        <div className="space-y-5">
          <Card>
            <CardHeader className="border-b border-rp-border pb-3">
              <CardTitle className="text-sm">
                Fan-In vs. Fan-Out Flow Comparison
              </CardTitle>
              <CardDescription>
                Inbound vs. outbound transaction counts across potential
                intermediary clusters
              </CardDescription>
            </CardHeader>
            <CardContent className="h-60 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#26354B" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                  <YAxis stroke="#94A3B8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111B2E",
                      borderColor: "#26354B",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="fanIn" name="Inbound (Fan-In)" fill="#38BDF8" />
                  <Bar
                    dataKey="fanOut"
                    name="Outbound (Fan-Out)"
                    fill="#F59E0B"
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {clusters.map((cluster) => {
              const sourceAcc = cluster.accountIds[0] ?? "Source";
              const intermediaryAcc = cluster.accountIds[1] ?? "Intermediary";
              const destAcc = cluster.accountIds[2] ?? "Destination";

              return (
                <Card key={cluster.clusterId}>
                  <CardHeader className="space-y-2 border-b border-rp-border">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-rp-primary">
                        {cluster.clusterId}
                      </span>
                      <RiskBadge
                        level={cluster.riskLevel}
                        score={cluster.riskScore}
                      />
                    </div>
                    <CardTitle className="text-base">{cluster.label}</CardTitle>
                    <CardDescription>
                      Pass-through ratio:{" "}
                      <strong className="text-rp-text">
                        {Math.round(cluster.passThroughRatio * 100)}%
                      </strong>{" "}
                      · Avg hold: {cluster.avgHoldMinutes}m · Fan-in:{" "}
                      {cluster.fanInCount} / Fan-out: {cluster.fanOutCount}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4 pt-4">
                    <div className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                        Potential Flow Path (Lead)
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Badge variant="neutral" className="font-mono">
                          Source: {sourceAcc}
                        </Badge>
                        <ArrowRight className="h-3.5 w-3.5 text-rp-text-secondary" />
                        <Badge variant="warning" className="font-mono">
                          Intermediary: {intermediaryAcc}
                        </Badge>
                        <ArrowRight className="h-3.5 w-3.5 text-rp-text-secondary" />
                        <Badge variant="info" className="font-mono">
                          Destination: {destAcc}
                        </Badge>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                        Supporting Risk Indicators
                      </h4>
                      <IndicatorList indicators={cluster.indicators} />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-rp-border pt-3">
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={`/customers/${encodeURIComponent(sourceAcc)}`}
                        >
                          <span>Inspect {sourceAcc}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      {onOpenCase ? (
                        <Button
                          size="sm"
                          onClick={() => onOpenCase("CASE-2026-039")}
                        >
                          Review Linked Case
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
