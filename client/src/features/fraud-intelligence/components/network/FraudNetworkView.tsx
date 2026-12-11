"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookmarkCheck,
  Download,
  Expand,
  Globe,
  HardDrive,
  History,
  Landmark,
  Network,
  RefreshCw,
  Search,
  ShieldAlert,
  User,
  ZoomIn,
  ZoomOut,
  ArrowRightLeft,
} from "lucide-react";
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
import type { RiskLevel } from "@/types/risk";
import {
  exportNetworkReport,
  fetchFraudNetwork,
  fetchNetworkHistory,
  saveNetworkSnapshot,
} from "../../services/investigationApi";
import type {
  FraudNetworkEdge,
  FraudNetworkGraph,
  FraudNetworkNode,
  NetworkEntityType,
  NetworkInvestigationSnapshot,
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

const ENTITY_COLORS: Record<string, string> = {
  customer: "#8B5CF6",
  account: "#8B5CF6",
  device: "#10B981",
  ip: "#38BDF8",
  beneficiary: "#F59E0B",
  transaction: "#EF4444",
  merchant: "#64748B",
};

type InspectorTab = "devices" | "identities" | "ips" | "events" | "geo";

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

export function FraudNetworkView({
  initialCustomerId,
  onOpenCase,
}: FraudNetworkViewProps) {
  const [customerInput, setCustomerInput] = React.useState(
    initialCustomerId ?? "",
  );
  const [activeCustomerQuery, setActiveCustomerQuery] = React.useState<
    string | undefined
  >(initialCustomerId || undefined);
  const [depth, setDepth] = React.useState<1 | 2>(2);
  const [expandedCustomerIds, setExpandedCustomerIds] = React.useState<
    string[]
  >([]);

  const [graph, setGraph] = React.useState<FraudNetworkGraph | null>(null);
  const [history, setHistory] = React.useState<NetworkInvestigationSnapshot[]>(
    [],
  );
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>(
    null,
  );
  const [inspectorTab, setInspectorTab] =
    React.useState<InspectorTab>("events");

  const [entityFilter, setEntityFilter] = React.useState<
    NetworkEntityType | "all"
  >("all");
  const [riskFilter, setRiskFilter] = React.useState<RiskLevel | "all">("all");
  const [relationshipFilter, setRelationshipFilter] =
    React.useState<string>("all");

  // Timeline cutoff (percentage 10..100 of chronological detected edges)
  const [timelinePercent, setTimelinePercent] = React.useState(100);
  const [zoom, setZoom] = React.useState(1);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [actionNotice, setActionNotice] = React.useState<string | null>(null);
  const [savingSnapshot, setSavingSnapshot] = React.useState(false);
  const [refreshTick, setRefreshTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    void fetchFraudNetwork(activeCustomerQuery, {
      depth,
      expand: expandedCustomerIds,
    })
      .then((res) => {
        if (!active) return;
        setGraph(res);
        const primaryNodes = res.entityNodes?.length
          ? res.entityNodes
          : res.nodes;
        setSelectedNodeId((prev) =>
          prev && primaryNodes.some((n) => n.id === prev)
            ? prev
            : (res.rootCustomerId ?? primaryNodes[0]?.id ?? null),
        );
        setError(null);
        if (res.rootCustomerId && !res.isSynthetic) {
          void fetchNetworkHistory(res.rootCustomerId)
            .then((items) => {
              if (active) setHistory(items);
            })
            .catch(() => {});
        }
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
  }, [activeCustomerQuery, depth, expandedCustomerIds, refreshTick]);

  const activeNodes: FraudNetworkNode[] = React.useMemo(() => {
    if (!graph) return [];
    return graph.entityNodes && graph.entityNodes.length > 0
      ? graph.entityNodes
      : graph.nodes;
  }, [graph]);

  const activeEdges: FraudNetworkEdge[] = React.useMemo(() => {
    if (!graph) return [];
    return graph.entityEdges && graph.entityEdges.length > 0
      ? graph.entityEdges
      : graph.edges;
  }, [graph]);

  const relationshipTypes = React.useMemo(
    () => Array.from(new Set(activeEdges.map((e) => e.relationship))),
    [activeEdges],
  );

  const entityTypesPresent = React.useMemo(
    () => Array.from(new Set(activeNodes.map((n) => n.entityType))),
    [activeNodes],
  );

  const filteredNodes = React.useMemo(() => {
    return activeNodes.filter((n) => {
      if (entityFilter !== "all" && n.entityType !== entityFilter) return false;
      if (riskFilter !== "all" && n.riskLevel !== riskFilter) return false;
      return true;
    });
  }, [activeNodes, entityFilter, riskFilter]);

  const filteredNodeIds = React.useMemo(
    () => new Set(filteredNodes.map((n) => n.id)),
    [filteredNodes],
  );

  const timelineFilteredEdges = React.useMemo(() => {
    const base = activeEdges.filter((e) => {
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

    if (timelinePercent >= 100 || base.length <= 1) return base;
    const sorted = [...base].sort((a, b) =>
      (a.detectedAt ?? "").localeCompare(b.detectedAt ?? ""),
    );
    const keepCount = Math.max(
      1,
      Math.ceil((sorted.length * timelinePercent) / 100),
    );
    return sorted.slice(0, keepCount);
  }, [activeEdges, filteredNodeIds, relationshipFilter, timelinePercent]);

  // Deterministic radial / layered layout placing root/hubs centered and rings outside
  const nodePositions = React.useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const cx = 360;
    const cy = 230;

    const rootNode =
      filteredNodes.find((n) => n.isRoot) ?? filteredNodes[0];
    if (!rootNode) return map;

    map.set(rootNode.id, { x: cx, y: cy });

    const ring1 = filteredNodes.filter(
      (n) =>
        n.id !== rootNode.id &&
        (n.entityType === "customer" || n.entityType === "account" || n.isHub),
    );
    const ring2 = filteredNodes.filter(
      (n) => n.id !== rootNode.id && !ring1.some((r) => r.id === n.id),
    );

    ring1.forEach((n, idx) => {
      const angle = (idx / Math.max(ring1.length, 1)) * Math.PI * 2 - Math.PI / 2;
      map.set(n.id, {
        x: cx + Math.cos(angle) * 115,
        y: cy + Math.sin(angle) * 95,
      });
    });

    ring2.forEach((n, idx) => {
      const angle =
        (idx / Math.max(ring2.length, 1)) * Math.PI * 2 - Math.PI / 3;
      const rx = 250 + (idx % 2) * 32;
      const ry = 170 + (idx % 2) * 18;
      map.set(n.id, {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      });
    });

    return map;
  }, [filteredNodes]);

  const selectedNode = React.useMemo(
    () =>
      activeNodes.find((n) => n.id === selectedNodeId) ??
      filteredNodes[0] ??
      null,
    [activeNodes, filteredNodes, selectedNodeId],
  );

  const selectedDetail = React.useMemo(() => {
    if (!selectedNode || !graph?.nodeDetails) return null;
    return graph.nodeDetails[selectedNode.id] ?? null;
  }, [graph, selectedNode]);

  const selectedEdges = React.useMemo(() => {
    if (!selectedNode) return [];
    return timelineFilteredEdges.filter(
      (e) => e.source === selectedNode.id || e.target === selectedNode.id,
    );
  }, [timelineFilteredEdges, selectedNode]);

  const handleLoadCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customerInput.trim();
    setLoading(true);
    setExpandedCustomerIds([]);
    setActiveCustomerQuery(trimmed || undefined);
  };

  const handleExpandSelectedCustomer = () => {
    if (!selectedNode?.customerId) return;
    if (expandedCustomerIds.includes(selectedNode.customerId)) return;
    setLoading(true);
    setExpandedCustomerIds((prev) => [...prev, selectedNode.customerId!]);
  };

  const handleSaveSnapshot = async () => {
    const subjectId = graph?.rootCustomerId;
    if (!subjectId || graph?.isSynthetic) return;
    setSavingSnapshot(true);
    setActionNotice(null);
    try {
      const snap = await saveNetworkSnapshot(subjectId);
      setHistory((prev) => [snap, ...prev]);
      setActionNotice(`Saved snapshot "${snap.title}" to PostgreSQL history.`);
    } catch (err) {
      setActionNotice(
        err instanceof Error ? err.message : "Failed to save network snapshot.",
      );
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleExport = async (format: "json" | "csv") => {
    const subjectId = graph?.rootCustomerId;
    if (!subjectId || graph?.isSynthetic) {
      if (graph) {
        triggerDownload(
          `riskpulse-network-${subjectId ?? "synthetic"}.json`,
          JSON.stringify(graph, null, 2),
          "application/json",
        );
      }
      return;
    }
    try {
      const report = await exportNetworkReport(subjectId, format);
      triggerDownload(report.filename, report.content, report.mimeType);
      setActionNotice(`Exported ${report.filename}`);
    } catch (err) {
      setActionNotice(
        err instanceof Error ? err.message : "Failed to export network report.",
      );
    }
  };

  const renderNodeIcon = (entityType: string) => {
    switch (entityType) {
      case "device":
        return <HardDrive className="h-4 w-4" />;
      case "ip":
        return <Globe className="h-4 w-4" />;
      case "beneficiary":
        return <Landmark className="h-4 w-4" />;
      case "transaction":
        return <ArrowRightLeft className="h-4 w-4" />;
      default:
        return <User className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-5">
      {/* Control & Investigation Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rp-border bg-rp-card p-3.5">
        <form
          onSubmit={handleLoadCustomer}
          className="flex flex-wrap items-center gap-2"
        >
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-rp-text-muted" />
            <Input
              value={customerInput}
              onChange={(e) => setCustomerInput(e.target.value)}
              placeholder="Customer ID or external ID (e.g. DEMO-CUST-003)"
              className="pl-8 text-xs"
            />
          </div>
          <Button type="submit" size="sm" disabled={loading}>
            Analyze Graph
          </Button>
          <Button
            type="button"
            variant={depth === 2 ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setLoading(true);
              setDepth((d) => (d === 2 ? 1 : 2));
            }}
          >
            Depth: {depth}-Hop
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {graph?.isSynthetic ? <SyntheticDataBadge /> : null}
          {graph?.networkRisk ? (
            <RiskBadge
              level={graph.networkRisk.riskLevel}
              score={graph.networkRisk.suspicionScore}
            />
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleSaveSnapshot()}
            disabled={savingSnapshot || !graph?.rootCustomerId || graph?.isSynthetic}
          >
            <BookmarkCheck className="h-3.5 w-3.5" />
            <span>{savingSnapshot ? "Saving..." : "Save History"}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleExport("json")}
            disabled={!graph}
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleExport("csv")}
            disabled={!graph}
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </Button>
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
          </Button>
        </div>
      </div>

      {/* Multi-Signal Network Evidence Disclaimer */}
      <div className="flex items-start justify-between gap-3 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
          <div>
            <p className="text-rp-text">
              {graph?.networkRisk?.summary ??
                "Correlating accounts, devices, IPs, beneficiaries, and flagged transactions."}
            </p>
            <p className="mt-0.5 text-[11px] text-rp-text-secondary">
              {graph?.disclaimer ??
                "Shared IPs, devices, or beneficiaries are investigative indicators only and never standalone proof of fraud."}
            </p>
          </div>
        </div>
        {actionNotice ? (
          <Badge variant="success" className="shrink-0">
            {actionNotice}
          </Badge>
        ) : null}
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          aria-label="Filter node type"
          value={entityFilter}
          onChange={(e) =>
            setEntityFilter(e.target.value as NetworkEntityType | "all")
          }
          className="h-8 rounded-md border border-rp-border bg-rp-card px-2.5 text-xs text-rp-text"
        >
          <option value="all">All Entity Types ({activeNodes.length})</option>
          {entityTypesPresent.map((type) => (
            <option key={type} value={type}>
              Entity: {type}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter node risk"
          value={riskFilter}
          onChange={(e) =>
            setRiskFilter(e.target.value as RiskLevel | "all")
          }
          className="h-8 rounded-md border border-rp-border bg-rp-card px-2.5 text-xs text-rp-text"
        >
          <option value="all">All Risk Levels</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          aria-label="Filter relationship type"
          value={relationshipFilter}
          onChange={(e) => setRelationshipFilter(e.target.value)}
          className="h-8 rounded-md border border-rp-border bg-rp-card px-2.5 text-xs text-rp-text"
        >
          <option value="all">
            All Relationships ({activeEdges.length})
          </option>
          {relationshipTypes.map((rel) => (
            <option key={rel} value={rel}>
              {rel.replace(/_/g, " ")}
            </option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-3 text-[11px] text-rp-text-secondary">
          {(["customer", "device", "ip", "beneficiary", "transaction"] as const).map(
            (type) => (
              <span key={type} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: ENTITY_COLORS[type] }}
                />
                <span className="capitalize">{type}</span>
              </span>
            ),
          )}
        </div>
      </div>

      {loading ? (
        <LoadingState
          title="Building multi-entity fraud relationship graph..."
        />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : !graph || filteredNodes.length === 0 ? (
        <EmptyState
          title="No Matching Network Entities"
          description="Try broadening entity, risk, or relationship filters."
        />
      ) : (
        <>
          {/* Split-Pane Group-IB Style Graph Canvas + Nodes Details Inspector */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Left: Interactive Multi-Entity Relationship Graph */}
            <Card className="lg:col-span-7">
              <CardHeader className="border-b border-rp-border pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <Network className="h-4 w-4 text-rp-primary" />
                      <span>
                        Interactive Entity Graph ({filteredNodes.length} nodes ·{" "}
                        {timelineFilteredEdges.length} links)
                      </span>
                    </CardTitle>
                    <CardDescription>
                      Click any node to inspect devices, IPs, events, or expand
                      connected accounts.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      aria-label="Zoom out"
                      onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      aria-label="Zoom in"
                      onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </Button>
                    {selectedNode?.customerId ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-[11px]"
                        onClick={handleExpandSelectedCustomer}
                      >
                        <Expand className="h-3 w-3" />
                        <span>Expand Node</span>
                      </Button>
                    ) : null}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 pt-4">
                <div className="overflow-auto rounded-lg border border-rp-border bg-[#0B1220] p-2">
                  <svg
                    viewBox="0 0 720 460"
                    className="h-[380px] w-full"
                    style={{
                      transform: `scale(${zoom})`,
                      transformOrigin: "center center",
                    }}
                    role="img"
                    aria-label="Interactive fraud relationship graph"
                  >
                    {timelineFilteredEdges.map((edge) => {
                      const from = nodePositions.get(edge.source);
                      const to = nodePositions.get(edge.target);
                      if (!from || !to) return null;
                      const isFocused =
                        selectedNode &&
                        (edge.source === selectedNode.id ||
                          edge.target === selectedNode.id);

                      return (
                        <g key={edge.id}>
                          <line
                            x1={from.x}
                            y1={from.y}
                            x2={to.x}
                            y2={to.y}
                            stroke={
                              edge.flagged
                                ? "#F59E0B"
                                : isFocused
                                  ? "#8B5CF6"
                                  : "#334155"
                            }
                            strokeWidth={isFocused ? 2.5 : edge.flagged ? 2 : 1.3}
                            strokeDasharray={
                              edge.origin === "DYNAMIC" ? "4 3" : undefined
                            }
                            strokeOpacity={isFocused ? 0.95 : 0.72}
                          />
                          {isFocused ? (
                            <text
                              x={(from.x + to.x) / 2}
                              y={(from.y + to.y) / 2 - 4}
                              textAnchor="middle"
                              fill="#CBD5E1"
                              fontSize="8.5"
                            >
                              {edge.relationship.replace(/_/g, " ")}
                            </text>
                          ) : null}
                        </g>
                      );
                    })}

                    {filteredNodes.map((node) => {
                      const pos = nodePositions.get(node.id);
                      if (!pos) return null;
                      const isSelected = selectedNode?.id === node.id;
                      const stroke =
                        RISK_STROKE[node.riskLevel] ?? "#64748B";
                      const fill =
                        ENTITY_COLORS[node.entityType] ?? "#8B5CF6";
                      const radius = node.isRoot ? 25 : node.isHub ? 22 : 17;

                      return (
                        <g
                          key={node.id}
                          transform={`translate(${pos.x}, ${pos.y})`}
                          className="cursor-pointer"
                          onClick={() => setSelectedNodeId(node.id)}
                        >
                          {node.isHub ? (
                            <circle
                              r={radius + 6}
                              fill="none"
                              stroke="#F59E0B"
                              strokeWidth={1.5}
                              strokeDasharray="3 2"
                            />
                          ) : null}
                          <circle
                            r={radius}
                            fill={fill}
                            fillOpacity={isSelected ? 0.35 : 0.22}
                            stroke={isSelected ? "#FFFFFF" : stroke}
                            strokeWidth={isSelected ? 3 : 2}
                          />
                          <text
                            textAnchor="middle"
                            dy="3"
                            fill="#F8FAFC"
                            fontSize="9"
                            fontWeight="600"
                          >
                            {node.entityType === "customer" ||
                            node.entityType === "account"
                              ? node.riskScore
                              : node.entityType.slice(0, 3).toUpperCase()}
                          </text>
                          <text
                            textAnchor="middle"
                            dy={radius + 13}
                            fill="#E2E8F0"
                            fontSize="9.5"
                            fontWeight={isSelected ? "700" : "500"}
                          >
                            {node.label.length > 20
                              ? `${node.label.slice(0, 18)}…`
                              : node.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Timeline Scrubber */}
                <div className="flex items-center gap-3 rounded-lg border border-rp-border bg-rp-sidebar/60 px-3 py-2 text-xs">
                  <span className="shrink-0 font-medium text-rp-text-secondary">
                    Activity Timeline:
                  </span>
                  <input
                    type="range"
                    aria-label="Filter network edges chronologically"
                    min={15}
                    max={100}
                    step={5}
                    value={timelinePercent}
                    onChange={(e) => setTimelinePercent(Number(e.target.value))}
                    className="w-full accent-[#8B5CF6]"
                  />
                  <Badge variant="neutral" className="shrink-0">
                    {timelinePercent}% ({timelineFilteredEdges.length}/
                    {activeEdges.length} links)
                  </Badge>
                </div>
              </CardContent>
            </Card>

            {/* Right: Nodes Details Split Inspector (Devices / Identities / IP Addresses / Events / Geo) */}
            <Card className="lg:col-span-5">
              <CardHeader className="border-b border-rp-border pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-sm">
                      {selectedNode
                        ? renderNodeIcon(selectedNode.entityType)
                        : null}
                      <span>Nodes details</span>
                    </CardTitle>
                    <CardDescription>
                      {selectedNode
                        ? `${selectedNode.label} · ${selectedNode.entityType.toUpperCase()}`
                        : "Select a node to inspect telemetry and relationships."}
                    </CardDescription>
                  </div>
                  {selectedNode ? (
                    <RiskBadge
                      level={selectedNode.riskLevel}
                      score={selectedNode.riskScore}
                    />
                  ) : null}
                </div>

                {/* Inspector Tabs matching Reference Image 1 */}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(
                    [
                      [
                        "devices",
                        `Devices (${selectedDetail?.devices.length ?? 0})`,
                      ],
                      [
                        "identities",
                        `Identities (${selectedDetail?.identities.length ?? 0})`,
                      ],
                      [
                        "ips",
                        `IPs (${selectedDetail?.ipAddresses.length ?? 0})`,
                      ],
                      [
                        "events",
                        `Events (${selectedDetail?.events.length ?? 0})`,
                      ],
                      [
                        "geo",
                        `Geo (${selectedDetail?.geoPoints.length ?? 0})`,
                      ],
                    ] as Array<[InspectorTab, string]>
                  ).map(([tabKey, tabLabel]) => (
                    <Button
                      key={tabKey}
                      type="button"
                      size="sm"
                      variant={inspectorTab === tabKey ? "default" : "outline"}
                      className="h-7 px-2.5 text-[11px]"
                      onClick={() => setInspectorTab(tabKey)}
                    >
                      {tabLabel}
                    </Button>
                  ))}
                </div>
              </CardHeader>

              <CardContent className="max-h-[420px] space-y-3 overflow-y-auto pt-4 text-xs">
                {!selectedNode ? null : (
                  <>
                    {/* Customer Profile & Investigation Deep-Links */}
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rp-border bg-rp-sidebar/60 p-2.5">
                      {selectedNode.customerId ? (
                        <>
                          <Button asChild size="sm" variant="outline" className="h-7 text-[11px]">
                            <Link
                              href={`/customers/${encodeURIComponent(selectedNode.customerId)}`}
                            >
                              <span>Customer Profile</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </Link>
                          </Button>
                          <Button asChild size="sm" variant="secondary" className="h-7 text-[11px]">
                            <Link
                              href={`/customer-intelligence?customerId=${encodeURIComponent(selectedNode.customerId)}`}
                            >
                              <span>Device & Bio Intel</span>
                            </Link>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            onClick={() => {
                              setLoading(true);
                              setActiveCustomerQuery(selectedNode.customerId);
                            }}
                          >
                            Pivot Root Here
                          </Button>
                        </>
                      ) : (
                        <span className="text-[11px] text-rp-text-secondary">
                          Degree: {selectedEdges.length} direct link(s)
                        </span>
                      )}
                      {onOpenCase ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => onOpenCase("CASE-2026-9001")}
                        >
                          Open Case Workbench
                        </Button>
                      ) : null}
                    </div>

                    {/* Tab Body */}
                    {inspectorTab === "devices" ? (
                      <div className="space-y-2">
                        {(selectedDetail?.devices ?? []).length === 0 ? (
                          <p className="text-rp-text-secondary">
                            No device records linked to this node.
                          </p>
                        ) : (
                          selectedDetail!.devices.map((dev) => (
                            <div
                              key={dev.id}
                              className="rounded-md border border-rp-border bg-rp-sidebar/70 p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-rp-text">
                                  {dev.deviceName ?? "Unnamed Device"}
                                </span>
                                <Badge
                                  variant={dev.isTrusted ? "success" : "warning"}
                                >
                                  {dev.isTrusted ? "Trusted" : "Untrusted"}
                                </Badge>
                              </div>
                              <p className="mt-1 font-mono text-[11px] text-rp-text-secondary">
                                Fingerprint: {dev.fingerprintHash}
                              </p>
                              <p className="mt-0.5 text-[11px] text-rp-text-secondary">
                                {dev.os ?? "OS N/A"} · {dev.browser ?? "Browser N/A"}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    ) : null}

                    {inspectorTab === "identities" ? (
                      <div className="space-y-2">
                        {(selectedDetail?.identities ?? []).length === 0 ? (
                          <p className="text-rp-text-secondary">
                            No customer identities resolved for this node.
                          </p>
                        ) : (
                          selectedDetail!.identities.map((ident) => (
                            <div
                              key={ident.id}
                              className="flex items-center justify-between gap-2 rounded-md border border-rp-border bg-rp-sidebar/70 p-2.5"
                            >
                              <div>
                                <p className="font-medium text-rp-text">
                                  {ident.fullName} ({ident.externalId})
                                </p>
                                <p className="text-[11px] text-rp-text-secondary">
                                  {ident.email}
                                </p>
                              </div>
                              <Button asChild size="sm" variant="outline" className="h-7 text-[11px]">
                                <Link href={`/customers/${encodeURIComponent(ident.id)}`}>
                                  Open
                                </Link>
                              </Button>
                            </div>
                          ))
                        )}
                      </div>
                    ) : null}

                    {inspectorTab === "ips" ? (
                      <div className="space-y-2">
                        {(selectedDetail?.ipAddresses ?? []).length === 0 ? (
                          <p className="text-rp-text-secondary">
                            No IP telemetry observed for this node.
                          </p>
                        ) : (
                          selectedDetail!.ipAddresses.map((ipRow) => (
                            <div
                              key={ipRow.ip}
                              className="flex items-center justify-between rounded-md border border-rp-border bg-rp-sidebar/70 p-2.5"
                            >
                              <span className="font-mono text-rp-text">
                                {ipRow.ip}
                              </span>
                              <span className="text-rp-text-secondary">
                                {ipRow.occurrences} event(s) ·{" "}
                                {ipRow.countries.join(", ") || "Geo N/A"}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    ) : null}

                    {inspectorTab === "events" ? (
                      <div className="space-y-2">
                        {(selectedDetail?.events ?? []).length === 0 ? (
                          <div className="space-y-1.5">
                            {selectedEdges.map((e) => (
                              <div
                                key={e.id}
                                className="flex items-center justify-between rounded-md border border-rp-border bg-rp-sidebar/70 p-2"
                              >
                                <span className="text-rp-text">
                                  {e.relationship.replace(/_/g, " ")}
                                </span>
                                <span className="text-rp-text-secondary">
                                  {Math.round(e.weight * 100)}% conf
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          selectedDetail!.events.map((ev) => (
                            <div
                              key={ev.id}
                              className="flex items-start justify-between gap-2 rounded-md border border-rp-border bg-rp-sidebar/70 p-2.5"
                            >
                              <div>
                                <p className="font-medium text-rp-text">
                                  {ev.title}
                                </p>
                                <p className="mt-0.5 text-[10px] text-rp-text-muted">
                                  {new Date(ev.timestamp).toLocaleString()} ·{" "}
                                  {ev.category}
                                </p>
                              </div>
                              <Badge
                                variant={
                                  ev.score >= 80
                                    ? "critical"
                                    : ev.score >= 50
                                      ? "warning"
                                      : "neutral"
                                }
                              >
                                {ev.score}
                              </Badge>
                            </div>
                          ))
                        )}
                      </div>
                    ) : null}

                    {inspectorTab === "geo" ? (
                      <div className="space-y-2">
                        {(selectedDetail?.geoPoints ?? []).length === 0 ? (
                          <p className="text-rp-text-secondary">
                            No geographic location history recorded.
                          </p>
                        ) : (
                          selectedDetail!.geoPoints.map((pt, idx) => (
                            <div
                              key={`${pt.timestamp}-${idx}`}
                              className="flex items-center justify-between rounded-md border border-rp-border bg-rp-sidebar/70 p-2.5"
                            >
                              <span className="text-rp-text">
                                {pt.location}, {pt.country}
                              </span>
                              <span className="text-[11px] text-rp-text-secondary">
                                {new Date(pt.timestamp).toLocaleString()}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Clusters, Suspicious Hubs, and Persisted Network History */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  Detected Communities ({graph.clusters?.length ?? 0})
                </CardTitle>
                <CardDescription>
                  Connected customer components ranked by multi-signal correlation
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {(graph.clusters ?? []).length === 0 ? (
                  <p className="text-rp-text-secondary">
                    No multi-account clusters detected in this scope.
                  </p>
                ) : (
                  graph.clusters!.map((cl) => (
                    <div
                      key={cl.clusterId}
                      className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-rp-text">
                          {cl.label}
                        </span>
                        <RiskBadge
                          level={cl.riskLevel}
                          score={cl.combinedRiskScore}
                        />
                      </div>
                      <p className="mt-1 text-rp-text-secondary">
                        {cl.explanation}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  Suspicious Hubs ({graph.hubs?.length ?? 0})
                </CardTitle>
                <CardDescription>
                  Shared devices, IPs, or beneficiaries across multiple accounts
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {(graph.hubs ?? []).length === 0 ? (
                  <p className="text-rp-text-secondary">
                    No cross-account hub entities identified in current view.
                  </p>
                ) : (
                  graph.hubs!.map((hub) => (
                    <div
                      key={hub.hubId}
                      onClick={() => setSelectedNodeId(hub.hubId)}
                      className="cursor-pointer rounded-lg border border-rp-border bg-rp-sidebar/60 p-2.5 transition-colors hover:border-rp-primary/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-rp-text">
                          {hub.label}
                        </span>
                        <Badge variant="warning">
                          {hub.connectedCustomerCount} accounts
                        </Badge>
                      </div>
                      <p className="mt-1 text-rp-text-secondary">
                        {hub.reasons[0]}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <History className="h-4 w-4 text-rp-primary" />
                  <span>Network Investigation History</span>
                </CardTitle>
                <CardDescription>
                  Saved graph snapshots & audit trail for this customer
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {history.length === 0 ? (
                  <p className="text-rp-text-secondary">
                    No saved snapshots yet. Click &quot;Save History&quot; to archive this
                    network analysis.
                  </p>
                ) : (
                  history.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-rp-text">
                          {item.title}
                        </span>
                        <Badge variant="info">
                          {Math.round(item.suspicionScore)}/100
                        </Badge>
                      </div>
                      <p className="mt-1 text-rp-text-secondary">
                        {item.summary}
                      </p>
                      <p className="mt-1 text-[10px] text-rp-text-muted">
                        {new Date(item.createdAt).toLocaleString()}
                        {item.actorUser ? ` · by ${item.actorUser.name}` : ""}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
