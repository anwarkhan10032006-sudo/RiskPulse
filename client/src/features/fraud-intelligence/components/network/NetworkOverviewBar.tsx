"use client";

import * as React from "react";
import {
  AlertTriangle,
  Clock,
  HardDrive,
  Landmark,
  Network,
  Users,
} from "lucide-react";
import type { LiveFraudNetworkGraph } from "./types";

interface NetworkOverviewBarProps {
  graph: LiveFraudNetworkGraph;
  onSelectEdge?: (edgeId: string) => void;
}

function formatShortDate(iso?: string): string {
  if (!iso) return "Unknown time";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelationshipLabel(rel: string): string {
  return rel
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function NetworkOverviewBar({
  graph,
  onSelectEdge,
}: NetworkOverviewBarProps) {
  const connectedCustomersCount = graph.customerNodes.length;

  const sharedDevicesCount = React.useMemo(() => {
    const sharedFromHubs = graph.hubs.filter(
      (h) => h.entityType === "device" && h.connectedCustomerCount > 1,
    ).length;
    if (sharedFromHubs > 0) return sharedFromHubs;
    const sharedDeviceIds = new Set(
      graph.customerEdges
        .filter((e) => e.relationshipType === "SHARED_DEVICE")
        .map((e) => e.sharedAttribute),
    );
    return sharedDeviceIds.size;
  }, [graph]);

  const sharedBeneficiariesCount = React.useMemo(() => {
    const sharedFromHubs = graph.hubs.filter(
      (h) => h.entityType === "beneficiary" && h.connectedCustomerCount > 1,
    ).length;
    if (sharedFromHubs > 0) return sharedFromHubs;
    const sharedBenIds = new Set(
      graph.customerEdges
        .filter((e) => e.relationshipType === "SHARED_BENEFICIARY")
        .map((e) => e.sharedAttribute),
    );
    return sharedBenIds.size;
  }, [graph]);

  const suspiciousClustersCount = graph.clusters.length;

  const nodeLabelMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const node of graph.entityNodes) {
      map.set(node.id, node.label);
    }
    return map;
  }, [graph.entityNodes]);

  const recentConnections = React.useMemo(() => {
    const sourceEdges =
      graph.entityEdges.length > 0 ? graph.entityEdges : graph.customerEdges;
    return [...sourceEdges]
      .sort((a, b) => (b.detectedAt ?? "").localeCompare(a.detectedAt ?? ""))
      .slice(0, 3);
  }, [graph.entityEdges, graph.customerEdges]);

  const importantFindings = React.useMemo(() => {
    const findings: string[] = [];
    if (graph.networkRisk.summary) {
      findings.push(graph.networkRisk.summary);
    }
    for (const hub of graph.hubs.slice(0, 2)) {
      findings.push(
        `${hub.label} (${hub.entityType}) links ${hub.connectedCustomerCount} customer accounts.`,
      );
    }
    if (findings.length === 0) {
      findings.push(
        "No multi-account shared infrastructure hubs were detected in the current scope.",
      );
    }
    return findings.slice(0, 3);
  }, [graph]);

  const cards = [
    {
      label: "Connected Customers",
      value: connectedCustomersCount,
      icon: Users,
      accent: "#7C3AED",
    },
    {
      label: "Shared Devices",
      value: sharedDevicesCount,
      icon: HardDrive,
      accent: "#059669",
    },
    {
      label: "Shared Beneficiaries",
      value: sharedBeneficiariesCount,
      icon: Landmark,
      accent: "#D97736",
    },
    {
      label: "Suspicious Clusters",
      value: suspiciousClustersCount,
      icon: Network,
      accent: "#DC2626",
    },
  ];

  return (
    <section aria-label="Network Overview" className="space-y-3">
      {/* Four real KPI summary cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border px-4 py-3.5 transition-colors"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  {card.label}
                </span>
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: "var(--ci-subtle)",
                    color: card.accent,
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p
                className="mt-2 text-2xl font-bold tracking-tight"
                style={{ color: "var(--ci-text)" }}
              >
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Compact Strip: Recently Discovered Connections + Important Network Findings */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div
          className="rounded-xl border px-4 py-3"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="mb-2 flex items-center gap-1.5">
            <Clock
              className="h-3.5 w-3.5"
              style={{ color: "var(--ci-accent)" }}
            />
            <h2
              className="text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--ci-text)" }}
            >
              Recently Discovered Connections
            </h2>
          </div>
          {recentConnections.length === 0 ? (
            <p
              className="text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              No connections recorded for this customer yet.
            </p>
          ) : (
            <div className="space-y-1.5">
              {recentConnections.map((edge) => {
                const src = nodeLabelMap.get(edge.source) ?? edge.source;
                const tgt = nodeLabelMap.get(edge.target) ?? edge.target;
                return (
                  <button
                    key={edge.id}
                    type="button"
                    onClick={() => onSelectEdge?.(edge.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-opacity hover:opacity-85 cursor-pointer"
                    style={{ backgroundColor: "var(--ci-subtle)" }}
                  >
                    <span
                      className="truncate font-medium"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {src}{" "}
                      <span style={{ color: "var(--ci-accent)" }}>
                        · {formatRelationshipLabel(edge.relationshipType)} ·
                      </span>{" "}
                      {tgt}
                    </span>
                    <span
                      className="shrink-0 text-[11px]"
                      style={{ color: "var(--ci-text-secondary)" }}
                    >
                      {formatShortDate(edge.detectedAt)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div
          className="rounded-xl border px-4 py-3"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="mb-2 flex items-center gap-1.5">
            <AlertTriangle
              className="h-3.5 w-3.5"
              style={{ color: "var(--ci-accent)" }}
            />
            <h2
              className="text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--ci-text)" }}
            >
              Important Network Findings
            </h2>
          </div>
          <ul className="space-y-1.5">
            {importantFindings.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs leading-relaxed"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: "var(--ci-accent)" }}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
