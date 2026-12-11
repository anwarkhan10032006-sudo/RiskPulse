"use client";

import * as React from "react";
import {
  ArrowRightLeft,
  Expand,
  FilterX,
  Globe,
  HardDrive,
  Landmark,
  Maximize2,
  User,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  FraudNetworkEntityNode,
  FraudNetworkRelationEdge,
  GraphSelection,
  NetworkEntityKind,
  NetworkRiskTier,
} from "./types";

interface ConnectionGraphCanvasProps {
  nodes: FraudNetworkEntityNode[];
  edges: FraudNetworkRelationEdge[];
  theme: "light" | "dark";
  depth: 1 | 2;
  selection: GraphSelection;
  highlightedClusterNodeIds: Set<string> | null;
  entityFilter: NetworkEntityKind | "all";
  riskFilter: NetworkRiskTier | "all";
  relationshipFilter: string;
  relationshipOptions: string[];
  loadingExpansion: boolean;
  onSelect: (next: GraphSelection) => void;
  onEntityFilterChange: (next: NetworkEntityKind | "all") => void;
  onRiskFilterChange: (next: NetworkRiskTier | "all") => void;
  onRelationshipFilterChange: (next: string) => void;
  onResetFilters: () => void;
  onToggleDepth: (next: 1 | 2) => void;
  onExpandCustomerNode: (customerId: string) => void;
}

const ENTITY_PALETTE: Record<
  NetworkEntityKind,
  { light: string; dark: string; label: string; shortTag: string }
> = {
  customer: {
    light: "#7C3AED",
    dark: "#A78BFA",
    label: "Customer",
    shortTag: "CU",
  },
  device: {
    light: "#059669",
    dark: "#34D399",
    label: "Device",
    shortTag: "DV",
  },
  ip: {
    light: "#2563EB",
    dark: "#60A5FA",
    label: "IP Address",
    shortTag: "IP",
  },
  beneficiary: {
    light: "#D97736",
    dark: "#FBBF24",
    label: "Beneficiary",
    shortTag: "BN",
  },
  transaction: {
    light: "#DC2626",
    dark: "#F87171",
    label: "Transaction",
    shortTag: "TX",
  },
};

function getEntityColor(kind: NetworkEntityKind, theme: "light" | "dark") {
  const palette = ENTITY_PALETTE[kind] ?? ENTITY_PALETTE.customer;
  return theme === "dark" ? palette.dark : palette.light;
}

function truncateLabel(text: string, max = 18): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function renderLegendIcon(kind: NetworkEntityKind) {
  switch (kind) {
    case "device":
      return <HardDrive className="h-3 w-3" />;
    case "ip":
      return <Globe className="h-3 w-3" />;
    case "beneficiary":
      return <Landmark className="h-3 w-3" />;
    case "transaction":
      return <ArrowRightLeft className="h-3 w-3" />;
    default:
      return <User className="h-3 w-3" />;
  }
}

export function ConnectionGraphCanvas({
  nodes,
  edges,
  theme,
  depth,
  selection,
  highlightedClusterNodeIds,
  entityFilter,
  riskFilter,
  relationshipFilter,
  relationshipOptions,
  loadingExpansion,
  onSelect,
  onEntityFilterChange,
  onRiskFilterChange,
  onRelationshipFilterChange,
  onResetFilters,
  onToggleDepth,
  onExpandCustomerNode,
}: ConnectionGraphCanvasProps) {
  const [zoom, setZoom] = React.useState(1);
  const [pan, setPan] = React.useState({ x: 0, y: 0 });
  const dragStateRef = React.useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  const hasActiveFilters =
    entityFilter !== "all" ||
    riskFilter !== "all" ||
    relationshipFilter !== "all";

  // Deterministic concentric Linkurious-style layout: root centered, customers/hubs inner ring, peripherals outer ring
  const positions = React.useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const cx = 420;
    const cy = 245;

    const rootNode = nodes.find((n) => n.isRoot) ?? nodes[0];
    if (!rootNode) return map;

    map.set(rootNode.id, { x: cx, y: cy });

    const innerRing = nodes.filter(
      (n) =>
        n.id !== rootNode.id &&
        (n.entityType === "customer" || n.isHub === true),
    );
    const outerRing = nodes.filter(
      (n) => n.id !== rootNode.id && !innerRing.some((r) => r.id === n.id),
    );

    innerRing.forEach((node, index) => {
      const angle =
        (index / Math.max(innerRing.length, 1)) * Math.PI * 2 - Math.PI / 2;
      const rx = innerRing.length <= 3 ? 145 : 165;
      const ry = innerRing.length <= 3 ? 110 : 120;
      map.set(node.id, {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      });
    });

    outerRing.forEach((node, index) => {
      const angle =
        (index / Math.max(outerRing.length, 1)) * Math.PI * 2 - Math.PI / 3;
      const rx = 295 + (index % 2) * 34;
      const ry = 185 + (index % 2) * 20;
      map.set(node.id, {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      });
    });

    return map;
  }, [nodes]);

  // Compute direct 1-hop neighborhood for active selection or focused cluster
  const focusSet = React.useMemo(() => {
    if (highlightedClusterNodeIds && highlightedClusterNodeIds.size > 0) {
      const focusedNodes = new Set<string>(highlightedClusterNodeIds);
      const focusedEdges = new Set<string>();
      for (const edge of edges) {
        if (
          highlightedClusterNodeIds.has(edge.source) ||
          highlightedClusterNodeIds.has(edge.target)
        ) {
          focusedEdges.add(edge.id);
          focusedNodes.add(edge.source);
          focusedNodes.add(edge.target);
        }
      }
      return { nodes: focusedNodes, edges: focusedEdges };
    }

    if (!selection) return null;

    const focusedNodes = new Set<string>();
    const focusedEdges = new Set<string>();

    if (selection.kind === "node") {
      focusedNodes.add(selection.id);
      for (const edge of edges) {
        if (edge.source === selection.id || edge.target === selection.id) {
          focusedEdges.add(edge.id);
          focusedNodes.add(edge.source);
          focusedNodes.add(edge.target);
        }
      }
    } else if (selection.kind === "edge") {
      const targetEdge = edges.find((e) => e.id === selection.id);
      if (targetEdge) {
        focusedEdges.add(targetEdge.id);
        focusedNodes.add(targetEdge.source);
        focusedNodes.add(targetEdge.target);
      }
    }

    return focusedNodes.size > 0
      ? { nodes: focusedNodes, edges: focusedEdges }
      : null;
  }, [selection, edges, highlightedClusterNodeIds]);

  const selectedNode =
    selection?.kind === "node"
      ? nodes.find((n) => n.id === selection.id) ?? null
      : null;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest("[data-graph-interactive='true']")) {
      return;
    }
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = (e.clientX - dragStateRef.current.startX) / zoom;
    const dy = (e.clientY - dragStateRef.current.startY) / zoom;
    setPan({
      x: dragStateRef.current.originX + dx,
      y: dragStateRef.current.originY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragStateRef.current.active) {
      dragStateRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }
    }
  };

  const handleResetFit = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const gridDotColor = theme === "dark" ? "#38332F" : "#DFDBD4";
  const edgeBaseStroke = theme === "dark" ? "#5C544D" : "#B8B1A7";
  const edgeHighlightStroke = theme === "dark" ? "#E58A4B" : "#D97736";
  const canvasBg = theme === "dark" ? "#1E1D1C" : "#FAF9F6";
  const labelTextColor = theme === "dark" ? "#F5F3F0" : "#252525";
  const edgePillBg = theme === "dark" ? "#242424" : "#FFFFFF";

  return (
    <section
      aria-label="Connection Graph"
      className="overflow-hidden rounded-xl border"
      style={{
        backgroundColor: "var(--ci-card)",
        borderColor: "var(--ci-border)",
      }}
    >
      {/* Top Toolbar: Filters + Progressive Expansion Controls */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-3"
        style={{ borderColor: "var(--ci-border)" }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by Entity Type"
            value={entityFilter}
            onChange={(e) =>
              onEntityFilterChange(e.target.value as NetworkEntityKind | "all")
            }
            className="h-8 rounded-lg border px-2.5 text-xs font-medium focus:outline-none"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <option value="all">All Entities</option>
            <option value="customer">Customer</option>
            <option value="device">Device</option>
            <option value="ip">IP Address</option>
            <option value="beneficiary">Beneficiary</option>
            <option value="transaction">Transaction</option>
          </select>

          <select
            aria-label="Filter by Risk Level"
            value={riskFilter}
            onChange={(e) =>
              onRiskFilterChange(e.target.value as NetworkRiskTier | "all")
            }
            className="h-8 rounded-lg border px-2.5 text-xs font-medium focus:outline-none"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <option value="all">All Risk Levels</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            aria-label="Filter by Relationship Type"
            value={relationshipFilter}
            onChange={(e) => onRelationshipFilterChange(e.target.value)}
            className="h-8 rounded-lg border px-2.5 text-xs font-medium focus:outline-none"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <option value="all">All Relationships</option>
            {relationshipOptions.map((rel) => (
              <option key={rel} value={rel}>
                {rel}
              </option>
            ))}
          </select>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-opacity hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-subtle)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              <FilterX className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          ) : null}
        </div>

        {/* Progressive Expansion + Zoom Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex rounded-lg border p-0.5"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
            }}
          >
            <button
              type="button"
              onClick={() => onToggleDepth(1)}
              className="rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
              style={
                depth === 1
                  ? { backgroundColor: "var(--ci-accent)", color: "#FFFFFF" }
                  : { color: "var(--ci-text-secondary)" }
              }
            >
              1-Hop
            </button>
            <button
              type="button"
              onClick={() => onToggleDepth(2)}
              className="rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
              style={
                depth === 2
                  ? { backgroundColor: "var(--ci-accent)", color: "#FFFFFF" }
                  : { color: "var(--ci-text-secondary)" }
              }
            >
              2-Hop
            </button>
          </div>

          {selectedNode?.entityType === "customer" && selectedNode.customerId ? (
            <button
              type="button"
              disabled={loadingExpansion}
              onClick={() => onExpandCustomerNode(selectedNode.customerId!)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-accent-soft)",
                borderColor: "var(--ci-accent)",
                color: "var(--ci-accent)",
              }}
            >
              <Expand className="h-3.5 w-3.5" />
              <span>
                {loadingExpansion ? "Expanding…" : "Expand Neighbors"}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-opacity hover:opacity-80 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.9, Number((z + 0.15).toFixed(2))))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-opacity hover:opacity-80 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset fit"
            title="Reset zoom and pan"
            onClick={handleResetFit}
            className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-opacity hover:opacity-80 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <Maximize2 className="h-3 w-3" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      {/* Main Canvas Area */}
      {nodes.length === 0 ? (
        <div
          className="flex h-[460px] flex-col items-center justify-center px-6 text-center"
          style={{ backgroundColor: canvasBg }}
        >
          <p
            className="text-sm font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            No matching connections. Adjust your filters.
          </p>
          <p
            className="mt-1 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Active entity, risk, or relationship filters hid all graph elements.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: "var(--ci-accent)" }}
          >
            <FilterX className="h-3.5 w-3.5" />
            <span>Reset Filters</span>
          </button>
        </div>
      ) : (
        <div
          className="relative h-[460px] w-full select-none overflow-hidden"
          style={{ backgroundColor: canvasBg }}
        >
          <svg
            viewBox="0 0 840 490"
            className="h-full w-full cursor-grab active:cursor-grabbing"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onClick={(e) => {
              if (
                !(e.target as HTMLElement).closest(
                  "[data-graph-interactive='true']",
                )
              ) {
                onSelect(null);
              }
            }}
          >
            <defs>
              <pattern
                id="fn-dot-grid"
                width="24"
                height="24"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="2" r="1" fill={gridDotColor} />
              </pattern>
            </defs>
            <rect width="840" height="490" fill="url(#fn-dot-grid)" />

            <g
              transform={`translate(420 245) scale(${zoom}) translate(${-420 + pan.x} ${-245 + pan.y})`}
            >
              {/* Edges */}
              {edges.map((edge) => {
                const src = positions.get(edge.source);
                const tgt = positions.get(edge.target);
                if (!src || !tgt) return null;

                const isSelectedEdge =
                  selection?.kind === "edge" && selection.id === edge.id;
                const isFocused =
                  !focusSet || focusSet.edges.has(edge.id) || isSelectedEdge;
                const mx = (src.x + tgt.x) / 2;
                const my = (src.y + tgt.y) / 2;

                const isSharedEdge = edge.relationshipType.startsWith("SHARED_");

                return (
                  <g
                    key={edge.id}
                    data-graph-interactive="true"
                    className="cursor-pointer"
                    opacity={isFocused ? 1 : 0.18}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect({ kind: "edge", id: edge.id });
                    }}
                  >
                    {/* Wide invisible click target for easy edge selection */}
                    <line
                      x1={src.x}
                      y1={src.y}
                      x2={tgt.x}
                      y2={tgt.y}
                      stroke="transparent"
                      strokeWidth={14}
                    />
                    <line
                      x1={src.x}
                      y1={src.y}
                      x2={tgt.x}
                      y2={tgt.y}
                      stroke={
                        isSelectedEdge || isSharedEdge
                          ? edgeHighlightStroke
                          : edgeBaseStroke
                      }
                      strokeWidth={isSelectedEdge ? 3 : isSharedEdge ? 2.2 : 1.5}
                      strokeDasharray={isSharedEdge ? "6 4" : undefined}
                    />
                    {(isSelectedEdge || isFocused) && (
                      <g transform={`translate(${mx}, ${my})`}>
                        <rect
                          x={-54}
                          y={-9}
                          width={108}
                          height={18}
                          rx={5}
                          fill={edgePillBg}
                          stroke={
                            isSelectedEdge ? edgeHighlightStroke : edgeBaseStroke
                          }
                          strokeWidth={isSelectedEdge ? 1.2 : 0.7}
                        />
                        <text
                          textAnchor="middle"
                          y={3.5}
                          fontSize={8.5}
                          fontWeight={600}
                          fill={labelTextColor}
                        >
                          {truncateLabel(edge.relationshipType, 16)}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Nodes */}
              {nodes.map((node) => {
                const pos = positions.get(node.id);
                if (!pos) return null;

                const color = getEntityColor(node.entityType, theme);
                const isSelectedNode =
                  selection?.kind === "node" && selection.id === node.id;
                const isFocused =
                  !focusSet || focusSet.nodes.has(node.id) || isSelectedNode;
                const radius = node.isRoot ? 26 : node.isHub ? 22 : 18;
                const tag =
                  ENTITY_PALETTE[node.entityType]?.shortTag ?? "EN";

                return (
                  <g
                    key={node.id}
                    data-graph-interactive="true"
                    transform={`translate(${pos.x}, ${pos.y})`}
                    className="cursor-pointer"
                    opacity={isFocused ? 1 : 0.22}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect({ kind: "node", id: node.id });
                    }}
                  >
                    {isSelectedNode || node.isRoot ? (
                      <circle
                        r={radius + 6}
                        fill="none"
                        stroke={
                          isSelectedNode ? edgeHighlightStroke : color
                        }
                        strokeWidth={isSelectedNode ? 2.5 : 1.5}
                        strokeDasharray={isSelectedNode ? undefined : "4 3"}
                      />
                    ) : null}

                    <circle
                      r={radius}
                      fill={color}
                      stroke={theme === "dark" ? "#191919" : "#FFFFFF"}
                      strokeWidth={2.5}
                    />

                    <text
                      textAnchor="middle"
                      y={4}
                      fontSize={10}
                      fontWeight={700}
                      fill="#FFFFFF"
                    >
                      {tag}
                    </text>

                    <text
                      textAnchor="middle"
                      y={radius + 15}
                      fontSize={10.5}
                      fontWeight={node.isRoot || isSelectedNode ? 700 : 500}
                      fill={labelTextColor}
                    >
                      {truncateLabel(node.label, 20)}
                    </text>

                    {node.sublabel ? (
                      <text
                        textAnchor="middle"
                        y={radius + 27}
                        fontSize={9}
                        fill={theme === "dark" ? "#AAA39C" : "#77716B"}
                      >
                        {truncateLabel(node.sublabel, 22)}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Floating Hint */}
          <div
            className="pointer-events-none absolute bottom-3 left-3 rounded-lg border px-2.5 py-1 text-[11px]"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text-secondary)",
            }}
          >
            Click any node or line to inspect · Drag canvas to pan ·{" "}
            {nodes.length} nodes · {edges.length} links
          </div>
        </div>
      )}

      {/* Entity Legend */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5"
        style={{
          borderColor: "var(--ci-border)",
          backgroundColor: "var(--ci-bg)",
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          {(Object.keys(ENTITY_PALETTE) as NetworkEntityKind[]).map((kind) => {
            const color = getEntityColor(kind, theme);
            return (
              <span
                key={kind}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                <span
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: color }}
                >
                  {renderLegendIcon(kind)}
                </span>
                <span>{ENTITY_PALETTE[kind].label}</span>
              </span>
            );
          })}
        </div>
        <span
          className="text-[11px]"
          style={{ color: "var(--ci-text-secondary)" }}
        >
          Dashed orange link = Shared cross-account attribute
        </span>
      </div>
    </section>
  );
}
