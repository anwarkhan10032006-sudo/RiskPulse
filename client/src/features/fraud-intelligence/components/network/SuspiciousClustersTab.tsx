"use client";

import * as React from "react";
import { Eye, Info, Network } from "lucide-react";
import type { FraudNetworkCluster, LiveFraudNetworkGraph } from "./types";

interface SuspiciousClustersTabProps {
  graph: LiveFraudNetworkGraph;
  focusedClusterId: string | null;
  onViewClusterInGraph: (cluster: FraudNetworkCluster | null) => void;
}

function getRiskBadgeStyle(riskLevel: string): {
  bg: string;
  text: string;
} {
  switch (riskLevel.toLowerCase()) {
    case "critical":
    case "high":
      return { bg: "rgba(220, 38, 38, 0.14)", text: "#DC2626" };
    case "medium":
      return { bg: "rgba(217, 119, 54, 0.16)", text: "#D97736" };
    default:
      return { bg: "rgba(5, 150, 105, 0.14)", text: "#059669" };
  }
}

export function SuspiciousClustersTab({
  graph,
  focusedClusterId,
  onViewClusterInGraph,
}: SuspiciousClustersTabProps) {
  const customerNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const c of graph.customerNodes) {
      map.set(c.id, `${c.label} (${c.externalId})`);
    }
    return map;
  }, [graph.customerNodes]);

  return (
    <div className="space-y-4">
      {/* Investigative Framing Note */}
      <div
        className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs"
        style={{
          backgroundColor: "var(--ci-accent-soft)",
          borderColor: "var(--ci-border)",
          color: "var(--ci-text)",
        }}
      >
        <Info
          className="mt-0.5 h-4 w-4 shrink-0"
          style={{ color: "var(--ci-accent)" }}
        />
        <span>
          Shared devices, IP addresses, or beneficiaries are{" "}
          <strong>investigative clues only</strong> and do not confirm fraud on
          their own (for example, family members or shared workplace networks
          may legitimately share infrastructure).
        </span>
      </div>

      {graph.clusters.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-xl border px-6 py-10 text-center"
          style={{
            backgroundColor: "var(--ci-subtle)",
            borderColor: "var(--ci-border)",
          }}
        >
          <Network
            className="h-6 w-6"
            style={{ color: "var(--ci-text-secondary)" }}
          />
          <p
            className="mt-2 text-sm font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            No suspicious clusters detected
          </p>
          <p
            className="mt-1 max-w-sm text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            The analysed graph does not currently contain a multi-account
            cluster with shared infrastructure.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {graph.clusters.map((cluster) => {
            const memberSet = new Set(cluster.memberCustomerIds);
            const isFocused = focusedClusterId === cluster.clusterId;

            const sharedDeviceHubs = graph.hubs.filter(
              (h) =>
                h.entityType === "device" &&
                h.connectedCustomerIds.some((cid) => memberSet.has(cid)),
            );

            const sharedBeneficiaryHubs = graph.hubs.filter(
              (h) =>
                h.entityType === "beneficiary" &&
                h.connectedCustomerIds.some((cid) => memberSet.has(cid)),
            );

            const relatedTransactions = graph.entityNodes.filter(
              (n) =>
                n.entityType === "transaction" &&
                n.customerId &&
                memberSet.has(n.customerId),
            );

            const badgeColors = getRiskBadgeStyle(cluster.riskLevel);

            return (
              <div
                key={cluster.clusterId}
                className="rounded-xl border p-4 transition-colors"
                style={{
                  backgroundColor: "var(--ci-subtle)",
                  borderColor: isFocused
                    ? "var(--ci-accent)"
                    : "var(--ci-border)",
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: badgeColors.bg,
                          color: badgeColors.text,
                        }}
                      >
                        Risk {cluster.combinedRiskScore}/100 ({cluster.riskLevel})
                      </span>
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: "var(--ci-text-secondary)" }}
                      >
                        Cluster ID: {cluster.clusterId}
                      </span>
                    </div>
                    <h3
                      className="mt-1 text-sm font-semibold"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {cluster.label}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onViewClusterInGraph(isFocused ? null : cluster)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                    style={
                      isFocused
                        ? {
                            backgroundColor: "var(--ci-card)",
                            color: "var(--ci-accent)",
                            border: "1px solid var(--ci-accent)",
                          }
                        : {
                            backgroundColor: "var(--ci-accent)",
                            color: "#FFFFFF",
                          }
                    }
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>
                      {isFocused ? "Clear Graph Focus" : "View in Graph"}
                    </span>
                  </button>
                </div>

                {/* Metrics Row */}
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <ClusterMetric
                    label="Connected Customers"
                    value={String(cluster.memberCount)}
                  />
                  <ClusterMetric
                    label="Shared Devices"
                    value={String(sharedDeviceHubs.length)}
                  />
                  <ClusterMetric
                    label="Shared Beneficiaries"
                    value={String(sharedBeneficiaryHubs.length)}
                  />
                  <ClusterMetric
                    label="Related Transactions"
                    value={String(relatedTransactions.length)}
                  />
                </div>

                {/* Member Accounts */}
                <div className="mt-3">
                  <p
                    className="text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    Connected Accounts
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {cluster.memberCustomerIds.map((cid) => (
                      <span
                        key={cid}
                        className="rounded-md border px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: "var(--ci-card)",
                          borderColor: "var(--ci-border)",
                          color: "var(--ci-text)",
                        }}
                      >
                        {customerNameById.get(cid) ?? cid}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Relationship Patterns & Cluster Risk Indicators */}
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p
                      className="text-[11px] font-semibold uppercase tracking-wide"
                      style={{ color: "var(--ci-text-secondary)" }}
                    >
                      Important Relationship Patterns
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {cluster.independentSignalTypes.length > 0 ? (
                        cluster.independentSignalTypes.map((sig) => (
                          <span
                            key={sig}
                            className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                            style={{
                              backgroundColor: "var(--ci-accent-soft)",
                              color: "var(--ci-accent)",
                            }}
                          >
                            {sig}
                          </span>
                        ))
                      ) : (
                        <span
                          className="text-xs"
                          style={{ color: "var(--ci-text-secondary)" }}
                        >
                          None recorded
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <p
                      className="text-[11px] font-semibold uppercase tracking-wide"
                      style={{ color: "var(--ci-text-secondary)" }}
                    >
                      Cluster Risk Indicators
                    </p>
                    <p
                      className="mt-1 text-xs leading-relaxed"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {cluster.explanation}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ClusterMetric({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="rounded-lg border px-3 py-2"
      style={{
        backgroundColor: "var(--ci-card)",
        borderColor: "var(--ci-border)",
      }}
    >
      <p
        className="text-[11px]"
        style={{ color: "var(--ci-text-secondary)" }}
      >
        {label}
      </p>
      <p
        className="mt-0.5 text-sm font-bold"
        style={{ color: "var(--ci-text)" }}
      >
        {value}
      </p>
    </div>
  );
}
