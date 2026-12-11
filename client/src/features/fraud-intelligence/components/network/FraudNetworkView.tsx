"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronDown,
  Download,
  History,
  Link2,
  Moon,
  Network,
  RefreshCw,
  Search,
  Sun,
  Users,
} from "lucide-react";
import { ConnectionDetailsTab } from "./ConnectionDetailsTab";
import { ConnectionGraphCanvas } from "./ConnectionGraphCanvas";
import {
  buildLocalCsvFromGraph,
  exportLiveNetworkReport,
  fetchLiveCustomerNetwork,
  fetchLiveNetworkHistory,
  fetchNetworkCustomers,
  saveLiveNetworkSnapshot,
} from "./fraudNetworkApi";
import { NetworkHistoryTab } from "./NetworkHistoryTab";
import { NetworkOverviewBar } from "./NetworkOverviewBar";
import { SuspiciousClustersTab } from "./SuspiciousClustersTab";
import type {
  DetailsTabId,
  FraudNetworkCluster,
  GraphSelection,
  LiveFraudNetworkGraph,
  NetworkCustomerOption,
  NetworkEntityKind,
  NetworkHistoryEvent,
  NetworkRiskTier,
  SavedNetworkSnapshot,
} from "./types";

export interface FraudNetworkViewProps {
  initialCustomerId?: string;
}

const THEME_STORAGE_KEY = "riskpulse_ci_theme";
const THEME_EVENT = "riskpulse-ci-theme-change";

function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function getClientThemeSnapshot(): "light" | "dark" {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark"
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string,
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const DETAIL_TABS: Array<{
  id: DetailsTabId;
  label: string;
  icon: typeof Link2;
}> = [
  { id: "details", label: "Connection Details", icon: Link2 },
  { id: "clusters", label: "Suspicious Clusters", icon: Network },
  { id: "history", label: "Network History", icon: History },
];

export function FraudNetworkView({
  initialCustomerId,
}: FraudNetworkViewProps) {
  const theme = React.useSyncExternalStore(
    subscribeTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot,
  );

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  // Directory + selection state
  const [directoryTick, setDirectoryTick] = React.useState(0);
  const [directoryState, setDirectoryState] = React.useState<{
    tick: number;
    items: NetworkCustomerOption[];
    error: string | null;
  }>({ tick: -1, items: [], error: null });

  const [searchQuery, setSearchQuery] = React.useState("");
  const [pendingCustomerId, setPendingCustomerId] = React.useState(
    initialCustomerId ?? "",
  );
  const [analysedCustomerId, setAnalysedCustomerId] = React.useState(
    initialCustomerId ?? "",
  );
  const [depth, setDepth] = React.useState<1 | 2>(1);
  const [expandedCustomerIds, setExpandedCustomerIds] = React.useState<
    string[]
  >([]);
  const [graphTick, setGraphTick] = React.useState(0);

  // Graph & history state
  const [graphState, setGraphState] = React.useState<{
    key: string;
    data: LiveFraudNetworkGraph | null;
    error: string | null;
  }>({ key: "", data: null, error: null });

  const [snapshots, setSnapshots] = React.useState<SavedNetworkSnapshot[]>([]);
  const [savingSnapshot, setSavingSnapshot] = React.useState(false);

  // Interactive selection, filters, export menu & notices
  const [selection, setSelection] = React.useState<GraphSelection>(null);
  const [focusedClusterId, setFocusedClusterId] = React.useState<string | null>(
    null,
  );
  const [activeDetailsTab, setActiveDetailsTab] =
    React.useState<DetailsTabId>("details");
  const [entityFilter, setEntityFilter] = React.useState<
    NetworkEntityKind | "all"
  >("all");
  const [riskFilter, setRiskFilter] = React.useState<NetworkRiskTier | "all">(
    "all",
  );
  const [relationshipFilter, setRelationshipFilter] = React.useState("all");
  const [exportMenuOpen, setExportMenuOpen] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const exportMenuRef = React.useRef<HTMLDivElement | null>(null);

  // Close export dropdown on outside click
  React.useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [exportMenuOpen]);

  // 1. Load live customer directory from GET /api/customers
  React.useEffect(() => {
    const controller = new AbortController();

    void fetchNetworkCustomers(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        const sorted = [...items].sort((a, b) => b.riskScore - a.riskScore);
        setDirectoryState({ tick: directoryTick, items: sorted, error: null });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setDirectoryState((prev) => ({
          tick: directoryTick,
          items: prev.items,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load customer directory.",
        }));
      });

    return () => controller.abort();
  }, [directoryTick]);

  const customers = directoryState.items;
  const loadingDirectory = directoryState.tick !== directoryTick;
  const directoryError = directoryState.error;

  // Determine effective customer to analyse (explicit choice or highest-risk customer when loaded)
  const effectiveAnalysedCustomerId =
    analysedCustomerId || (customers.length > 0 ? customers[0].id : "");
  const effectiveDropdownValue =
    pendingCustomerId || effectiveAnalysedCustomerId;

  const expandSignature = expandedCustomerIds.join(",");
  const activeGraphKey = effectiveAnalysedCustomerId
    ? `${effectiveAnalysedCustomerId}|d=${depth}|e=${expandSignature}|t=${graphTick}`
    : "";

  // 2. Load live graph + history for effectiveAnalysedCustomerId with strict race protection
  const requestSeqRef = React.useRef(0);

  React.useEffect(() => {
    if (!effectiveAnalysedCustomerId || !activeGraphKey) {
      return;
    }

    const controller = new AbortController();
    const requestSeq = ++requestSeqRef.current;

    void fetchLiveCustomerNetwork(effectiveAnalysedCustomerId, {
      depth,
      expand: expandedCustomerIds,
      signal: controller.signal,
    })
      .then((graph) => {
        if (controller.signal.aborted || requestSeq !== requestSeqRef.current) {
          return;
        }
        setGraphState({ key: activeGraphKey, data: graph, error: null });
        setSelection((prev) => {
          if (
            prev?.kind === "node" &&
            graph.entityNodes.some((n) => n.id === prev.id)
          ) {
            return prev;
          }
          if (
            prev?.kind === "edge" &&
            graph.entityEdges.some((e) => e.id === prev.id)
          ) {
            return prev;
          }
          return graph.rootCustomerId
            ? { kind: "node", id: graph.rootCustomerId }
            : null;
        });

        void fetchLiveNetworkHistory(graph.rootCustomerId, controller.signal)
          .then((items) => {
            if (
              !controller.signal.aborted &&
              requestSeq === requestSeqRef.current
            ) {
              setSnapshots(items);
            }
          })
          .catch(() => {
            if (
              !controller.signal.aborted &&
              requestSeq === requestSeqRef.current
            ) {
              setSnapshots([]);
            }
          });
      })
      .catch((err) => {
        if (controller.signal.aborted || requestSeq !== requestSeqRef.current) {
          return;
        }
        setGraphState({
          key: activeGraphKey,
          data: null,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load network data.",
        });
      });

    return () => controller.abort();
  }, [
    effectiveAnalysedCustomerId,
    activeGraphKey,
    depth,
    expandedCustomerIds,
  ]);

  const isGraphCurrent =
    Boolean(activeGraphKey) && graphState.key === activeGraphKey;
  const loadingGraph = Boolean(activeGraphKey) && !isGraphCurrent;
  const graph = isGraphCurrent ? graphState.data : null;
  const graphError = isGraphCurrent ? graphState.error : null;

  const filteredCustomerOptions = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.externalId.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q),
    );
  }, [customers, searchQuery]);

  // Relationship options and filtered graph elements
  const relationshipOptions = React.useMemo(() => {
    if (!graph) return [];
    return Array.from(
      new Set(graph.entityEdges.map((edge) => edge.relationshipType)),
    ).sort();
  }, [graph]);

  const filteredNodes = React.useMemo(() => {
    if (!graph) return [];
    return graph.entityNodes.filter((node) => {
      if (entityFilter !== "all" && node.entityType !== entityFilter) {
        return false;
      }
      if (riskFilter !== "all" && node.riskLevel !== riskFilter) {
        return false;
      }
      return true;
    });
  }, [graph, entityFilter, riskFilter]);

  const filteredEdges = React.useMemo(() => {
    if (!graph) return [];
    const nodeIds = new Set(filteredNodes.map((n) => n.id));
    return graph.entityEdges.filter((edge) => {
      if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
        return false;
      }
      if (
        relationshipFilter !== "all" &&
        edge.relationshipType !== relationshipFilter
      ) {
        return false;
      }
      return true;
    });
  }, [graph, filteredNodes, relationshipFilter]);

  // If relationship filter is active, hide completely isolated nodes when filtering by edge type
  const visibleNodes = React.useMemo(() => {
    if (relationshipFilter === "all") return filteredNodes;
    const connectedIds = new Set<string>();
    for (const edge of filteredEdges) {
      connectedIds.add(edge.source);
      connectedIds.add(edge.target);
    }
    return filteredNodes.filter((node) => connectedIds.has(node.id));
  }, [filteredNodes, filteredEdges, relationshipFilter]);

  // Focused cluster node IDs for highlighting in the graph
  const highlightedClusterNodeIds = React.useMemo(() => {
    if (!focusedClusterId || !graph) return null;
    const cluster = graph.clusters.find((c) => c.clusterId === focusedClusterId);
    if (!cluster) return null;
    return new Set<string>(cluster.memberCustomerIds);
  }, [focusedClusterId, graph]);

  const resetAllFilters = () => {
    setEntityFilter("all");
    setRiskFilter("all");
    setRelationshipFilter("all");
    setFocusedClusterId(null);
  };

  const handleAnalyseSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedSearch = searchQuery.trim();
    const matchedFromSearch =
      trimmedSearch.length > 0 && filteredCustomerOptions.length > 0
        ? filteredCustomerOptions[0].id
        : "";
    const targetId = pendingCustomerId || matchedFromSearch || effectiveDropdownValue;
    if (!targetId) return;

    setFocusedClusterId(null);
    setExpandedCustomerIds([]);
    setPendingCustomerId(targetId);
    setAnalysedCustomerId(targetId);
    setGraphTick((n) => n + 1);
    setStatusMessage(null);
  };

  const handleRefresh = () => {
    setStatusMessage(null);
    setDirectoryTick((n) => n + 1);
    if (effectiveAnalysedCustomerId) {
      setGraphTick((n) => n + 1);
    }
  };

  const handleExpandCustomerNode = (customerId: string) => {
    if (expandedCustomerIds.includes(customerId)) {
      if (depth === 1) {
        setDepth(2);
      }
      return;
    }
    setExpandedCustomerIds((prev) => [...prev, customerId]);
  };

  const handleViewClusterInGraph = (cluster: FraudNetworkCluster | null) => {
    if (!cluster) {
      setFocusedClusterId(null);
      return;
    }
    setFocusedClusterId(cluster.clusterId);
    if (cluster.memberCustomerIds[0]) {
      setSelection({ kind: "node", id: cluster.memberCustomerIds[0] });
    }
    setStatusMessage(`Focused cluster ${cluster.clusterId} in graph.`);
  };

  const handleHighlightHistoryEvent = (event: NetworkHistoryEvent) => {
    setFocusedClusterId(null);
    if (event.edgeId && graph?.entityEdges.some((e) => e.id === event.edgeId)) {
      setSelection({ kind: "edge", id: event.edgeId });
      setActiveDetailsTab("details");
      return;
    }
    const existingNodeId = event.relatedNodeIds.find((id) =>
      graph?.entityNodes.some((n) => n.id === id),
    );
    if (existingNodeId) {
      setSelection({ kind: "node", id: existingNodeId });
      setActiveDetailsTab("details");
    }
  };

  const handleSaveSnapshot = async () => {
    if (!graph?.rootCustomerId) return;
    setSavingSnapshot(true);
    setStatusMessage(null);
    try {
      const created = await saveLiveNetworkSnapshot(graph.rootCustomerId);
      setSnapshots((prev) => [created, ...prev]);
      setStatusMessage(`Saved network snapshot "${created.title}".`);
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "Unable to save snapshot right now.",
      );
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleExport = async (format: "json" | "csv") => {
    setExportMenuOpen(false);
    if (!graph) return;
    setExporting(true);
    setStatusMessage(null);
    try {
      const report = await exportLiveNetworkReport(graph.rootCustomerId, format);
      triggerFileDownload(report.filename, report.content, report.mimeType);
      setStatusMessage(`Downloaded ${report.filename}`);
    } catch {
      // Fallback: serialize currently analysed live graph directly on client
      if (format === "csv") {
        const csv = buildLocalCsvFromGraph(graph);
        const filename = `riskpulse-network-${graph.rootCustomerId}.csv`;
        triggerFileDownload(filename, csv, "text/csv; charset=utf-8");
        setStatusMessage(`Downloaded ${filename}`);
      } else {
        const filename = `riskpulse-network-${graph.rootCustomerId}.json`;
        triggerFileDownload(
          filename,
          JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              rootCustomerId: graph.rootCustomerId,
              nodes: graph.entityNodes,
              edges: graph.entityEdges,
              clusters: graph.clusters,
              hubs: graph.hubs,
              networkRisk: graph.networkRisk,
            },
            null,
            2,
          ),
          "application/json; charset=utf-8",
        );
        setStatusMessage(`Downloaded ${filename}`);
      }
    } finally {
      setExporting(false);
    }
  };

  // Check strict empty/error states
  const hasApiFailure = Boolean(directoryError || graphError);
  const noCustomersInDb =
    !loadingDirectory && !directoryError && customers.length === 0;
  const zeroConnectionsForCustomer =
    Boolean(graph) &&
    !loadingGraph &&
    graph!.entityEdges.length === 0 &&
    graph!.customerEdges.length === 0;

  return (
    <div
      data-ci-theme={theme}
      className={`${theme === "dark" ? "dark" : ""} -m-4 min-h-[calc(100vh-4rem)] p-4 transition-colors sm:-m-6 sm:p-6`}
      style={{
        backgroundColor: "var(--ci-bg)",
        color: "var(--ci-text)",
      }}
    >
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Page Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ color: "var(--ci-text)" }}
            >
              Fraud Network
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Discover connections between customers, devices and transactions.
            </p>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            className="inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-opacity hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            {theme === "light" ? (
              <>
                <Moon
                  className="h-3.5 w-3.5"
                  style={{ color: "var(--ci-accent)" }}
                />
                <span>Dark theme</span>
              </>
            ) : (
              <>
                <Sun
                  className="h-3.5 w-3.5"
                  style={{ color: "var(--ci-accent)" }}
                />
                <span>Light theme</span>
              </>
            )}
          </button>
        </div>

        {/* Search & Action Bar */}
        <form
          onSubmit={handleAnalyseSubmit}
          className="flex flex-wrap items-end justify-between gap-3 rounded-xl border p-4"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:max-w-2xl">
            <label className="block space-y-1">
              <span
                className="text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                Search customer or account
              </span>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5"
                  style={{ color: "var(--ci-text-secondary)" }}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by Customer ID or name…"
                  className="h-9 w-full rounded-lg border pl-8 pr-3 text-xs focus:outline-none"
                  style={{
                    backgroundColor: "var(--ci-bg)",
                    borderColor: "var(--ci-border)",
                    color: "var(--ci-text)",
                  }}
                />
              </div>
            </label>

            <label className="block space-y-1">
              <span
                className="text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                Select customer ({filteredCustomerOptions.length})
              </span>
              <select
                aria-label="Select customer for network analysis"
                value={effectiveDropdownValue}
                onChange={(e) => setPendingCustomerId(e.target.value)}
                disabled={loadingDirectory || customers.length === 0}
                className="h-9 w-full rounded-lg border px-3 text-xs font-medium focus:outline-none disabled:opacity-60"
                style={{
                  backgroundColor: "var(--ci-bg)",
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text)",
                }}
              >
                {customers.length === 0 ? (
                  <option value="">
                    {loadingDirectory
                      ? "Loading customers…"
                      : "No customers available"}
                  </option>
                ) : (
                  filteredCustomerOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.externalId} · {c.fullName} (Risk {c.riskScore})
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={loadingGraph || customers.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              <Network className="h-3.5 w-3.5" />
              <span>Analyse Graph</span>
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loadingDirectory || loadingGraph}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-bg)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              <RefreshCw
                className={
                  loadingDirectory || loadingGraph
                    ? "h-3.5 w-3.5 animate-spin"
                    : "h-3.5 w-3.5"
                }
              />
              <span>Refresh</span>
            </button>

            {/* Export Menu */}
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                disabled={!graph || exporting}
                onClick={() => setExportMenuOpen((open) => !open)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: "var(--ci-bg)",
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text)",
                }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exporting ? "Exporting…" : "Export"}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {exportMenuOpen ? (
                <div
                  className="absolute right-0 z-30 mt-1.5 w-40 overflow-hidden rounded-lg border shadow-md"
                  style={{
                    backgroundColor: "var(--ci-card)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void handleExport("json")}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium transition-colors hover:opacity-80 cursor-pointer"
                    style={{ color: "var(--ci-text)" }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport("csv")}
                    className="flex w-full items-center gap-2 border-t px-3 py-2 text-left text-xs font-medium transition-colors hover:opacity-80 cursor-pointer"
                    style={{
                      borderColor: "var(--ci-border)",
                      color: "var(--ci-text)",
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </form>

        {/* Action Status Notice */}
        {statusMessage ? (
          <div
            className="flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--ci-accent-soft)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-[11px] font-semibold underline cursor-pointer"
              style={{ color: "var(--ci-accent)" }}
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* State C: Backend / API Failure */}
        {hasApiFailure && !loadingDirectory && !loadingGraph ? (
          <div
            className="flex flex-col items-center justify-center rounded-xl border px-6 py-12 text-center"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
            }}
          >
            <AlertCircle className="h-7 w-7 text-rose-500" />
            <h2
              className="mt-3 text-base font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Unable to load network data. Please try again.
            </h2>
            <p
              className="mt-1 max-w-md text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              {graphError ?? directoryError}
            </p>
            <button
              type="button"
              onClick={handleRefresh}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : null}

        {/* State A: No Customers in Database */}
        {noCustomersInDb ? (
          <div
            className="flex flex-col items-center justify-center rounded-xl border px-6 py-12 text-center"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
            }}
          >
            <Users
              className="h-7 w-7"
              style={{ color: "var(--ci-accent)" }}
            />
            <h2
              className="mt-3 text-base font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              No customer records are available for network analysis.
            </h2>
            <p
              className="mt-1 max-w-md text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Add customer profiles before exploring shared devices,
              beneficiaries, and transaction connections.
            </p>
            <Link
              href="/customers"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              <span>View Customers</span>
            </Link>
          </div>
        ) : null}

        {/* Loading Skeleton */}
        {(loadingDirectory || loadingGraph) && !hasApiFailure ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-24 animate-pulse rounded-xl border"
                  style={{
                    backgroundColor: "var(--ci-card)",
                    borderColor: "var(--ci-border)",
                  }}
                />
              ))}
            </div>
            <div
              className="h-[460px] animate-pulse rounded-xl border"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
              }}
            />
          </div>
        ) : null}

        {/* Live Analysed Graph Workspace */}
        {graph && !loadingGraph && !hasApiFailure ? (
          <>
            {/* Section 1 — Network Overview */}
            <NetworkOverviewBar
              graph={graph}
              onSelectEdge={(edgeId) => {
                setFocusedClusterId(null);
                setSelection({ kind: "edge", id: edgeId });
                setActiveDetailsTab("details");
              }}
            />

            {/* State B: Customer Selected, Zero Connections Returned */}
            {zeroConnectionsForCustomer ? (
              <div
                className="flex flex-col items-center justify-center rounded-xl border px-6 py-12 text-center"
                style={{
                  backgroundColor: "var(--ci-card)",
                  borderColor: "var(--ci-border)",
                }}
              >
                <Network
                  className="h-7 w-7"
                  style={{ color: "var(--ci-text-secondary)" }}
                />
                <h2
                  className="mt-3 text-base font-semibold"
                  style={{ color: "var(--ci-text)" }}
                >
                  No connected entities found for this customer.
                </h2>
                <p
                  className="mt-1 max-w-md text-xs"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  No linked devices, IP addresses, beneficiaries, or flagged
                  transactions are currently recorded for this account.
                </p>
              </div>
            ) : (
              /* Main Investigation Stack: Connection Graph followed by 3-Tab Details Panel */
              <div className="space-y-5">
                {/* Section 2 — Main Connection Graph */}
                <ConnectionGraphCanvas
                  nodes={visibleNodes}
                  edges={filteredEdges}
                  theme={theme}
                  depth={depth}
                  selection={selection}
                  highlightedClusterNodeIds={highlightedClusterNodeIds}
                  entityFilter={entityFilter}
                  riskFilter={riskFilter}
                  relationshipFilter={relationshipFilter}
                  relationshipOptions={relationshipOptions}
                  loadingExpansion={loadingGraph}
                  onSelect={(next) => {
                    setFocusedClusterId(null);
                    setSelection(next);
                    if (next) setActiveDetailsTab("details");
                  }}
                  onEntityFilterChange={setEntityFilter}
                  onRiskFilterChange={setRiskFilter}
                  onRelationshipFilterChange={setRelationshipFilter}
                  onResetFilters={resetAllFilters}
                  onToggleDepth={(nextDepth) => setDepth(nextDepth)}
                  onExpandCustomerNode={handleExpandCustomerNode}
                />

                {/* Sections 3, 4, 5 — 3 Clean Investigation Tabs */}
                <section
                  aria-label="Investigation Details"
                  className="flex flex-col overflow-hidden rounded-xl border"
                  style={{
                    backgroundColor: "var(--ci-card)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <div
                    role="tablist"
                    aria-label="Fraud Network Investigation Tabs"
                    className="flex flex-wrap gap-1.5 border-b px-4 py-3"
                    style={{ borderColor: "var(--ci-border)" }}
                  >
                    {DETAIL_TABS.map((tab) => {
                      const Icon = tab.icon;
                      const isActive = activeDetailsTab === tab.id;
                      const countSuffix =
                        tab.id === "clusters"
                          ? ` (${graph.clusters.length})`
                          : tab.id === "history"
                            ? ` (${graph.entityEdges.length + snapshots.length})`
                            : "";
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setActiveDetailsTab(tab.id)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                          style={
                            isActive
                              ? {
                                  backgroundColor: "var(--ci-accent)",
                                  color: "#FFFFFF",
                                }
                              : {
                                  backgroundColor: "var(--ci-subtle)",
                                  color: "var(--ci-text-secondary)",
                                }
                          }
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>
                            {tab.label}
                            {countSuffix}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-4">
                    {activeDetailsTab === "details" ? (
                      <ConnectionDetailsTab
                        graph={graph}
                        selection={selection}
                        loadingExpansion={loadingGraph}
                        onSelectNode={(nodeId) => {
                          setFocusedClusterId(null);
                          setSelection({ kind: "node", id: nodeId });
                        }}
                        onExpandCustomerNode={handleExpandCustomerNode}
                      />
                    ) : null}

                    {activeDetailsTab === "clusters" ? (
                      <SuspiciousClustersTab
                        graph={graph}
                        focusedClusterId={focusedClusterId}
                        onViewClusterInGraph={handleViewClusterInGraph}
                      />
                    ) : null}

                    {activeDetailsTab === "history" ? (
                      <NetworkHistoryTab
                        graph={graph}
                        snapshots={snapshots}
                        savingSnapshot={savingSnapshot}
                        onSaveSnapshot={() => void handleSaveSnapshot()}
                        onHighlightHistoryEvent={handleHighlightHistoryEvent}
                      />
                    ) : null}
                  </div>
                </section>
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
