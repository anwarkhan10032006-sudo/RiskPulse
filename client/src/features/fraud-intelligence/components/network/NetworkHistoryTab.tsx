"use client";

import * as React from "react";
import { BookmarkPlus, Calendar, Clock, History } from "lucide-react";
import type {
  LiveFraudNetworkGraph,
  NetworkHistoryEvent,
  SavedNetworkSnapshot,
} from "./types";

interface NetworkHistoryTabProps {
  graph: LiveFraudNetworkGraph;
  snapshots: SavedNetworkSnapshot[];
  savingSnapshot: boolean;
  onSaveSnapshot: () => void;
  onHighlightHistoryEvent: (event: NetworkHistoryEvent) => void;
}

type DateRangeOption = "all" | "24h" | "7d" | "30d";

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function NetworkHistoryTab({
  graph,
  snapshots,
  savingSnapshot,
  onSaveSnapshot,
  onHighlightHistoryEvent,
}: NetworkHistoryTabProps) {
  const [dateFilter, setDateFilter] = React.useState<DateRangeOption>("all");
  const [filterAnchorMs, setFilterAnchorMs] = React.useState<number>(0);

  // Build chronological timeline strictly from live backend edges, flagged transactions, and saved snapshots
  const allEvents = React.useMemo<NetworkHistoryEvent[]>(() => {
    const nodeLabelMap = new Map(graph.entityNodes.map((n) => [n.id, n.label]));
    const items: NetworkHistoryEvent[] = [];

    // 1. Saved investigation snapshots from GET /api/network/:customerId/history
    for (const snap of snapshots) {
      items.push({
        id: `snap:${snap.id}`,
        timestamp: snap.createdAt,
        entityName: snap.title,
        entityId: graph.rootCustomerId,
        relatedNodeIds: [graph.rootCustomerId],
        relationshipType: "SNAPSHOT_RECORDED",
        category: "snapshot",
        summary: snap.summary,
      });
    }

    // 2. Live relationship & connection events from returned entityEdges
    for (const edge of graph.entityEdges) {
      const srcLabel = nodeLabelMap.get(edge.source) ?? edge.source;
      const tgtLabel = nodeLabelMap.get(edge.target) ?? edge.target;
      const isTx =
        edge.relationshipType === "INITIATED_TX" ||
        edge.relationshipType === "FUNDS_TO";

      items.push({
        id: `edge:${edge.id}`,
        timestamp: edge.detectedAt,
        entityName: `${srcLabel} → ${tgtLabel}`,
        edgeId: edge.id,
        relatedNodeIds: [edge.source, edge.target],
        relationshipType: edge.relationshipType,
        category: isTx ? "transaction" : "connection",
        summary: edge.sharedAttribute
          ? `Observed via ${edge.sharedAttribute}`
          : `Connection type ${edge.relationshipType}`,
      });
    }

    return items.sort((a, b) =>
      (b.timestamp ?? "").localeCompare(a.timestamp ?? ""),
    );
  }, [graph, snapshots]);

  const filteredEvents = React.useMemo(() => {
    if (dateFilter === "all" || filterAnchorMs === 0) return allEvents;
    const windowMs =
      dateFilter === "24h"
        ? 24 * 60 * 60 * 1000
        : dateFilter === "7d"
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;

    return allEvents.filter((ev) => {
      const ts = new Date(ev.timestamp).getTime();
      if (Number.isNaN(ts)) return false;
      return filterAnchorMs - ts <= windowMs;
    });
  }, [allEvents, dateFilter, filterAnchorMs]);

  return (
    <div className="space-y-4">
      {/* Controls Row: Date Filter + Save Snapshot */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Calendar
            className="h-3.5 w-3.5"
            style={{ color: "var(--ci-accent)" }}
          />
          <select
            aria-label="Filter network history by date"
            value={dateFilter}
            onChange={(e) => {
              const next = e.target.value as DateRangeOption;
              setDateFilter(next);
              setFilterAnchorMs(next === "all" ? 0 : Date.now());
            }}
            className="h-8 rounded-lg border px-2.5 text-xs font-medium focus:outline-none"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <option value="all">All dates ({allEvents.length})</option>
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
        </div>

        <button
          type="button"
          disabled={savingSnapshot}
          onClick={onSaveSnapshot}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
          style={{
            backgroundColor: "var(--ci-subtle)",
            borderColor: "var(--ci-border)",
            color: "var(--ci-text)",
          }}
        >
          <BookmarkPlus
            className="h-3.5 w-3.5"
            style={{ color: "var(--ci-accent)" }}
          />
          <span>{savingSnapshot ? "Saving…" : "Save Snapshot"}</span>
        </button>
      </div>

      {filteredEvents.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-xl border px-6 py-10 text-center"
          style={{
            backgroundColor: "var(--ci-subtle)",
            borderColor: "var(--ci-border)",
          }}
        >
          <History
            className="h-6 w-6"
            style={{ color: "var(--ci-text-secondary)" }}
          />
          <p
            className="mt-2 text-sm font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            No network events in this date range
          </p>
          <p
            className="mt-1 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Try expanding the date filter to view earlier connection activity.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredEvents.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => onHighlightHistoryEvent(ev)}
              className="flex w-full flex-wrap items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors hover:opacity-90 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-subtle)",
                borderColor: "var(--ci-border)",
              }}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: "var(--ci-accent-soft)",
                      color: "var(--ci-accent)",
                    }}
                  >
                    {ev.relationshipType}
                  </span>
                  <span
                    className="truncate text-xs font-semibold"
                    style={{ color: "var(--ci-text)" }}
                  >
                    {ev.entityName}
                  </span>
                </div>
                <p
                  className="text-[11px]"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  {ev.summary}
                </p>
              </div>
              <span
                className="inline-flex shrink-0 items-center gap-1 text-[11px]"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                <Clock className="h-3 w-3" />
                <span>{formatTimestamp(ev.timestamp)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
