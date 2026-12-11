"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Download,
  GitFork,
  Info,
  RefreshCw,
  Search,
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
import { Input } from "@/components/ui/input";
import { fetchMuleClusters } from "../../services/investigationApi";
import type { MuleClusterIndicator } from "../../types";
import { IndicatorList } from "../shared/IndicatorList";

interface MuleDetectionViewProps {
  initialCustomerId?: string;
  onOpenCase?: (caseId: string) => void;
}

function downloadEvidenceJson(cluster: MuleClusterIndicator) {
  const payload = {
    exportedAt: new Date().toISOString(),
    disclaimer:
      "Probabilistic mule suspicion lead only; requires investigator verification.",
    cluster,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `riskpulse-mule-evidence-${cluster.clusterId}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function MuleDetectionView({
  initialCustomerId,
  onOpenCase,
}: MuleDetectionViewProps) {
  const [customerInput, setCustomerInput] = React.useState(
    initialCustomerId ?? "",
  );
  const [activeCustomerQuery, setActiveCustomerQuery] = React.useState<
    string | undefined
  >(initialCustomerId || undefined);

  const [clusters, setClusters] = React.useState<MuleClusterIndicator[]>([]);
  const [disclaimer, setDisclaimer] = React.useState<string | undefined>();
  const [analyzedCount, setAnalyzedCount] = React.useState<number | undefined>();
  const [selectedClusterId, setSelectedClusterId] = React.useState<string | null>(
    null,
  );

  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    void fetchMuleClusters(activeCustomerQuery)
      .then((res) => {
        if (!active) return;
        setClusters(res.clusters);
        setDisclaimer(res.disclaimer);
        setAnalyzedCount(res.analyzedTransactions);
        setIsSynthetic(res.isSynthetic);
        setSelectedClusterId(res.clusters[0]?.clusterId ?? null);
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
  }, [activeCustomerQuery, refreshTick]);

  const selectedCluster = React.useMemo(
    () =>
      clusters.find((c) => c.clusterId === selectedClusterId) ??
      clusters[0] ??
      null,
    [clusters, selectedClusterId],
  );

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

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setActiveCustomerQuery(customerInput.trim() || undefined);
  };

  return (
    <div className="space-y-5">
      {/* Search & Status Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rp-border bg-rp-card p-3.5">
        <form
          onSubmit={handleFilterSubmit}
          className="flex flex-wrap items-center gap-2"
        >
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-rp-text-muted" />
            <Input
              value={customerInput}
              onChange={(e) => setCustomerInput(e.target.value)}
              placeholder="Filter by Customer ID (e.g. DEMO-CUST-003)"
              className="pl-8 text-xs"
            />
          </div>
          <Button type="submit" size="sm" disabled={loading}>
            Detect Chains
          </Button>
          {activeCustomerQuery ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setCustomerInput("");
                setLoading(true);
                setActiveCustomerQuery(undefined);
              }}
            >
              All Accounts
            </Button>
          ) : null}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {isSynthetic ? <SyntheticDataBadge /> : null}
          <Badge variant="neutral">
            {clusters.length} pattern lead(s)
            {analyzedCount !== undefined ? ` · ${analyzedCount} tx scanned` : ""}
          </Badge>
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
      </div>

      {/* Policy / Compliance Notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
        <span>
          {disclaimer ??
            "Rapid pass-through and fan-in/fan-out patterns are investigation leads only. RiskPulse never classifies an account as a confirmed money mule based solely on an isolated anomaly."}
        </span>
      </div>

      {loading ? (
        <LoadingState title="Analyzing fund concentration, pass-through timing, and transfer chains..." />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : clusters.length === 0 ? (
        <EmptyState
          title="No Pass-Through Flow Leads Detected"
          description="No suspicious concentration or rapid fund dispersion rings matched this filter."
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Left: Pattern Distribution Chart */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <GitFork className="h-4 w-4 text-rp-primary" />
                  <span>Concentration &amp; Dispersion Ratios</span>
                </CardTitle>
                <CardDescription>
                  Comparing incoming sources, distinct destinations, and
                  pass-through velocity
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid stroke="#26354B" strokeDasharray="3 3" />
                      <XAxis
                        dataKey="name"
                        stroke="#94A3B8"
                        fontSize={11}
                        tickLine={false}
                      />
                      <YAxis
                        stroke="#94A3B8"
                        fontSize={11}
                        tickLine={false}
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
                      <Bar
                        dataKey="fanIn"
                        name="Incoming / Senders"
                        fill="#8B5CF6"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="fanOut"
                        name="Outgoing Destinations"
                        fill="#F59E0B"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="passThroughPct"
                        name="Pass-Through %"
                        fill="#10B981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Right: Selected Cluster Interactive Source -> Intermediary -> Destination Fund Flow Visualizer */}
            <Card className="lg:col-span-7">
              <CardHeader className="border-b border-rp-border pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">
                      Source-to-Destination Fund Flow Reconstruction
                    </CardTitle>
                    <CardDescription>
                      {selectedCluster
                        ? `${selectedCluster.label} (${selectedCluster.clusterId})`
                        : "Select a lead cluster below to inspect fund chains"}
                    </CardDescription>
                  </div>
                  {selectedCluster ? (
                    <div className="flex items-center gap-2">
                      <RiskBadge
                        level={selectedCluster.riskLevel}
                        score={selectedCluster.riskScore}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => downloadEvidenceJson(selectedCluster)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Evidence JSON</span>
                      </Button>
                    </div>
                  ) : null}
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-4 text-xs">
                {selectedCluster ? (
                  <>
                    {/* Reconstructed Chains */}
                    {(selectedCluster.chains ?? []).length > 0 ? (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                          Detected Transfer Chains
                        </p>
                        {selectedCluster.chains!.map((chain) => (
                          <div
                            key={chain.chainId}
                            className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Badge variant="info">
                                {chain.patternType.replace(/_/g, " ")}
                              </Badge>
                              <span className="font-mono text-rp-text">
                                {chain.currency} {chain.totalAmount.toLocaleString()} ·{" "}
                                {chain.spanMinutes}m window
                              </span>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {chain.hopLabels.map((hop, idx) => (
                                <React.Fragment key={`${chain.chainId}-${idx}`}>
                                  <span className="rounded border border-rp-border bg-rp-card px-2 py-0.5 font-medium text-rp-text">
                                    {hop}
                                  </span>
                                  {idx < chain.hopLabels.length - 1 ? (
                                    <ArrowRight className="h-3.5 w-3.5 text-rp-warning" />
                                  ) : null}
                                </React.Fragment>
                              ))}
                            </div>
                            <p className="mt-1.5 text-rp-text-secondary">
                              {chain.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {/* Individual Hop Transactions */}
                    {(selectedCluster.flows ?? []).length > 0 ? (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                          Chronological Fund Flow Hops ({selectedCluster.flows!.length})
                        </p>
                        <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                          {selectedCluster.flows!.map((flow) => (
                            <div
                              key={flow.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rp-border bg-[#0B1220] px-2.5 py-2"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-rp-text">
                                  {flow.sourceLabel}
                                </span>
                                <ArrowRight className="h-3 w-3 text-rp-primary" />
                                <span className="font-medium text-rp-warning">
                                  {flow.targetLabel}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-rp-text">
                                  {flow.currency} {flow.amount.toLocaleString()} ({flow.channel})
                                </span>
                                <Badge
                                  variant={flow.riskScore >= 60 ? "critical" : "neutral"}
                                >
                                  Score {flow.riskScore}
                                </Badge>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </CardContent>
            </Card>
          </div>

          {/* Cluster Lead Cards */}
          <div className="grid gap-4 lg:grid-cols-2">
            {clusters.map((cluster) => {
              const isSelected = selectedCluster?.clusterId === cluster.clusterId;
              return (
                <Card
                  key={cluster.clusterId}
                  className={
                    isSelected ? "border-rp-primary ring-1 ring-rp-primary/40" : ""
                  }
                >
                  <CardHeader className="border-b border-rp-border pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <CardTitle className="text-sm">{cluster.label}</CardTitle>
                        <CardDescription>{cluster.clusterId}</CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        <RiskBadge
                          level={cluster.riskLevel}
                          score={cluster.riskScore}
                        />
                        <Button
                          size="sm"
                          variant={isSelected ? "default" : "outline"}
                          className="h-7 text-[11px]"
                          onClick={() => setSelectedClusterId(cluster.clusterId)}
                        >
                          {isSelected ? "Inspecting Flow" : "Inspect Flow"}
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 pt-4 text-xs">
                    <div className="grid grid-cols-4 gap-2 rounded-lg border border-rp-border bg-rp-sidebar/60 p-3">
                      <div>
                        <p className="text-rp-text-secondary">Fan-In</p>
                        <p className="mt-0.5 text-sm font-semibold text-rp-text">
                          {cluster.fanInCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-rp-text-secondary">Fan-Out</p>
                        <p className="mt-0.5 text-sm font-semibold text-rp-text">
                          {cluster.fanOutCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-rp-text-secondary">Pass-Through</p>
                        <p className="mt-0.5 text-sm font-semibold text-rp-warning">
                          {Math.round(cluster.passThroughRatio * 100)}%
                        </p>
                      </div>
                      <div>
                        <p className="text-rp-text-secondary">Avg Hold</p>
                        <p className="mt-0.5 text-sm font-semibold text-rp-text">
                          {cluster.avgHoldMinutes}m
                        </p>
                      </div>
                    </div>

                    {/* Intermediary Accounts */}
                    {(cluster.intermediaryAccounts ?? []).length > 0 ? (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                          Connected Intermediaries / Destinations
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {cluster.intermediaryAccounts!.map((inter) => (
                            <Badge key={inter.accountNumber} variant="warning">
                              {inter.name} ({inter.accountNumber}) ·{" "}
                              {inter.senderCount} sender(s) · INR{" "}
                              {inter.totalVolume.toLocaleString()}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {/* Related Accounts Navigation */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                        Involved Customer Accounts ({cluster.accountIds.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(cluster.customerNames ??
                          cluster.accountIds.map((id) => ({
                            id,
                            externalId: id,
                            fullName: id,
                          }))
                        ).map((acct) => (
                          <div key={acct.id} className="flex items-center gap-1">
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                            >
                              <Link
                                href={`/customers/${encodeURIComponent(acct.id)}`}
                              >
                                <span>
                                  {acct.fullName} ({acct.externalId})
                                </span>
                                <ArrowUpRight className="h-3 w-3" />
                              </Link>
                            </Button>
                            <Button
                              asChild
                              size="sm"
                              variant="secondary"
                              className="h-7 text-[11px]"
                            >
                              <Link
                                href={`/fraud-network?customerId=${encodeURIComponent(acct.id)}`}
                              >
                                Graph
                              </Link>
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                        Pattern Detection Evidence
                      </p>
                      <IndicatorList indicators={cluster.indicators} />
                    </div>

                    {onOpenCase ? (
                      <div className="flex justify-end border-t border-rp-border pt-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onOpenCase("CASE-2026-9001")}
                        >
                          <span>Inspect Related Case</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
