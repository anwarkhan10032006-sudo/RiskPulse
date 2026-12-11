"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Network, RefreshCw, ShieldAlert } from "lucide-react";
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
import type { RiskLevel } from "@/types/risk";
import { fetchFraudNetwork } from "../../services/investigationApi";
import type {
  FraudNetworkGraph,
  FraudNetworkNode,
  NetworkEntityType,
} from "../../types";

interface FraudNetworkViewProps {
  initialCustomerId?: string;
  onOpenCase?: (caseId: string) => void;
}

const RISK_STROKE: Record<RiskLevel, string> = {
  critical: "#EF4444",
  high: "#F59E0B",
  medium: "#38BDF8",
  low: "#10B981",
};

export function FraudNetworkView({
  initialCustomerId,
  onOpenCase,
}: FraudNetworkViewProps) {
  const [graph, setGraph] = React.useState<FraudNetworkGraph | null>(null);
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>(
    null,
  );
  const [entityFilter, setEntityFilter] = React.useState<
    NetworkEntityType | "all"
  >("all");
  const [riskFilter, setRiskFilter] = React.useState<RiskLevel | "all">("all");
  const [relationshipFilter, setRelationshipFilter] = React.useState<string>("all");

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    void fetchFraudNetwork(initialCustomerId)
      .then((res) => {
        if (!active) return;
        setGraph(res);
        setSelectedNodeId(res.nodes[0]?.id ?? null);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load fraud relationship network.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialCustomerId, refreshTick]);

  const relationshipTypes = React.useMemo(() => {
    if (!graph) return [];
    return Array.from(new Set(graph.edges.map((e) => e.relationship)));
  }, [graph]);

  const filteredNodes = React.useMemo(() => {
    if (!graph) return [];
    return graph.nodes.filter((n) => {
      if (entityFilter !== "all" && n.entityType !== entityFilter) return false;
      if (riskFilter !== "all" && n.riskLevel !== riskFilter) return false;
      return true;
    });
  }, [graph, entityFilter, riskFilter]);

  const filteredNodeIds = React.useMemo(
    () => new Set(filteredNodes.map((n) => n.id)),
    [filteredNodes],
  );

  const filteredEdges = React.useMemo(() => {
    if (!graph) return [];
    return graph.edges.filter((e) => {
      if (!filteredNodeIds.has(e.source) || !filteredNodeIds.has(e.target)) {
        return false;
      }
      if (
        relationshipFilter !== "all" &&
        e.relationship !== relationshipFilter
      ) {
        return false;
      }
      return true;
    });
  }, [graph, filteredNodeIds, relationshipFilter]);

  // Deterministic circular layout for SVG rendering
  const nodePositions = React.useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const count = filteredNodes.length;
    if (count === 0) return map;

    const cx = 320;
    const cy = 180;
    const radius = count === 1 ? 0 : 125;

    filteredNodes.forEach((node, idx) => {
      const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
      map.set(node.id, {
        x: Math.round(cx + radius * Math.cos(angle)),
        y: Math.round(cy + radius * Math.sin(angle)),
      });
    });
    return map;
  }, [filteredNodes]);

  const selectedNode: FraudNetworkNode | null = React.useMemo(() => {
    if (!selectedNodeId) return null;
    return filteredNodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [filteredNodes, selectedNodeId]);

  const selectedEdges = React.useMemo(() => {
    if (!selectedNode) return [];
    return filteredEdges.filter(
      (e) => e.source === selectedNode.id || e.target === selectedNode.id,
    );
  }, [filteredEdges, selectedNode]);

  const flaggedEdgeCount = filteredEdges.filter((e) => e.flagged).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {graph?.isSynthetic ? <SyntheticDataBadge /> : null}
          <Badge variant="neutral" className="gap-1.5">
            <Network className="h-3 w-3 text-rp-primary" />
            <span>
              {filteredNodes.length} entities · {filteredEdges.length} links (
              {flaggedEdgeCount} flagged)
            </span>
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
          <span>Refresh Graph</span>
        </Button>
      </div>

      <Card>
        <CardContent className="pt-5">
          <div className="grid gap-3 md:grid-cols-3">
            <select
              aria-label="Filter graph by entity type"
              value={entityFilter}
              onChange={(e) =>
                setEntityFilter(e.target.value as NetworkEntityType | "all")
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              <option value="all">All Entity Types</option>
              <option value="account">Account</option>
              <option value="device">Device</option>
              <option value="ip">IP Address</option>
              <option value="beneficiary">Beneficiary</option>
              <option value="merchant">Merchant</option>
            </select>

            <select
              aria-label="Filter graph by risk level"
              value={riskFilter}
              onChange={(e) =>
                setRiskFilter(e.target.value as RiskLevel | "all")
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              <option value="all">All Risk Levels</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              aria-label="Filter graph by relationship type"
              value={relationshipFilter}
              onChange={(e) => setRelationshipFilter(e.target.value)}
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              <option value="all">All Relationships</option>
              {relationshipTypes.map((rel) => (
                <option key={rel} value={rel}>
                  {rel.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState
          title="Building fraud relationship network..."
          description="Resolving entity nodes, shared devices, and flagged edges."
        />
      ) : error ? (
        <ErrorState
          title="Unable to load fraud network"
          message={error}
          onRetry={() => {
            setLoading(true);
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : filteredNodes.length === 0 ? (
        <EmptyState
          title="No entities match filters"
          description="Reset entity, risk, or relationship filters to explore the network."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="border-b border-rp-border pb-3">
              <CardTitle className="text-sm">
                Interactive Entity-Relationship Graph
              </CardTitle>
              <CardDescription>
                Select any node to inspect supporting evidence and cluster links.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <svg
                viewBox="0 0 640 360"
                className="h-80 w-full rounded-lg border border-rp-border bg-rp-sidebar/60"
                role="img"
                aria-label="Fraud relationship network graph"
              >
                {filteredEdges.map((edge) => {
                  const src = nodePositions.get(edge.source);
                  const tgt = nodePositions.get(edge.target);
                  if (!src || !tgt) return null;
                  const midX = (src.x + tgt.x) / 2;
                  const midY = (src.y + tgt.y) / 2;
                  return (
                    <g key={edge.id}>
                      <line
                        x1={src.x}
                        y1={src.y}
                        x2={tgt.x}
                        y2={tgt.y}
                        stroke={edge.flagged ? "#EF4444" : "#64748B"}
                        strokeWidth={edge.flagged ? 2.5 : 1.5}
                        strokeDasharray={edge.flagged ? undefined : "4 3"}
                        opacity={0.85}
                      />
                      <text
                        x={midX}
                        y={midY - 6}
                        textAnchor="middle"
                        className="fill-slate-400 text-[9px]"
                      >
                        {edge.relationship} ({Math.round(edge.weight * 100)}%)
                      </text>
                    </g>
                  );
                })}

                {filteredNodes.map((node) => {
                  const pos = nodePositions.get(node.id);
                  if (!pos) return null;
                  const isSelected = selectedNode?.id === node.id;
                  const stroke = RISK_STROKE[node.riskLevel];
                  return (
                    <g
                      key={node.id}
                      onClick={() => setSelectedNodeId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedNodeId(node.id);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Inspect node ${node.label}`}
                      className="cursor-pointer focus:outline-none"
                    >
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={isSelected ? 26 : 21}
                        fill="#172338"
                        stroke={stroke}
                        strokeWidth={isSelected ? 3.5 : 2}
                      />
                      <text
                        x={pos.x}
                        y={pos.y + 4}
                        textAnchor="middle"
                        className="fill-slate-100 text-[10px] font-semibold"
                      >
                        {node.riskScore}
                      </text>
                      <text
                        x={pos.x}
                        y={pos.y + 38}
                        textAnchor="middle"
                        className="fill-slate-200 text-[10px] font-medium"
                      >
                        {node.label}
                      </text>
                      <text
                        x={pos.x}
                        y={pos.y + 50}
                        textAnchor="middle"
                        className="fill-slate-400 text-[9px] uppercase"
                      >
                        {node.entityType}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="mt-3 rounded-lg border border-rp-border bg-rp-sidebar/50 p-3 text-xs text-rp-text-secondary">
                <div className="flex items-center gap-1.5 font-semibold text-rp-text">
                  <ShieldAlert className="h-3.5 w-3.5 text-rp-warning" />
                  <span>Cluster Suspicion Rationale</span>
                </div>
                <p className="mt-1">
                  {flaggedEdgeCount > 0
                    ? `${flaggedEdgeCount} high-confidence edge(s) connect multiple entities through shared device/beneficiary infrastructure. Review connected accounts for coordinated activity.`
                    : "No high-confidence flagged edges in the current view."}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="border-b border-rp-border pb-3">
              <CardTitle className="text-sm">Entity &amp; Edge Inspector</CardTitle>
              <CardDescription>
                {selectedNode
                  ? `${selectedNode.label} (${selectedNode.entityType})`
                  : "Select a node from the graph"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {selectedNode ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="neutral" className="uppercase">
                      {selectedNode.entityType}
                    </Badge>
                    <RiskBadge
                      level={selectedNode.riskLevel}
                      score={selectedNode.riskScore}
                    />
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                      Connected Relationships ({selectedEdges.length})
                    </h4>
                    {selectedEdges.length === 0 ? (
                      <p className="text-xs text-rp-text-secondary">
                        No visible edges for this entity under current filters.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {selectedEdges.map((edge) => (
                          <div
                            key={edge.id}
                            className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-rp-text">
                                {edge.source} → {edge.target}
                              </span>
                              <Badge
                                variant={edge.flagged ? "critical" : "neutral"}
                              >
                                {Math.round(edge.weight * 100)}%
                              </Badge>
                            </div>
                            <p className="mt-1 text-[11px] text-rp-text-secondary">
                              Relationship: {edge.relationship.replace(/_/g, " ")}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-rp-border pt-3">
                    {selectedNode.entityType === "account" ? (
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={`/customers/${encodeURIComponent(selectedNode.id)}`}
                        >
                          <span>Customer Profile</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    ) : null}
                    {onOpenCase ? (
                      <Button
                        size="sm"
                        onClick={() => onOpenCase("CASE-2026-041")}
                      >
                        Open Linked Case
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
