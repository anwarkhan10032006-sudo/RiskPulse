"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  Expand,
  ExternalLink,
  Link2,
  ShieldAlert,
  User,
} from "lucide-react";
import type {
  GraphSelection,
  LiveFraudNetworkGraph,
} from "./types";

interface ConnectionDetailsTabProps {
  graph: LiveFraudNetworkGraph;
  selection: GraphSelection;
  loadingExpansion: boolean;
  onSelectNode: (nodeId: string) => void;
  onExpandCustomerNode: (customerId: string) => void;
}

function formatDate(iso?: string): string {
  if (!iso) return "Not recorded";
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

function formatEntityType(type: string): string {
  switch (type) {
    case "customer":
      return "Customer";
    case "device":
      return "Device";
    case "ip":
      return "IP Address";
    case "beneficiary":
      return "Beneficiary";
    case "transaction":
      return "Transaction";
    default:
      return type;
  }
}

export function ConnectionDetailsTab({
  graph,
  selection,
  loadingExpansion,
  onSelectNode,
  onExpandCustomerNode,
}: ConnectionDetailsTabProps) {
  const nodeMap = React.useMemo(() => {
    const map = new Map(graph.entityNodes.map((n) => [n.id, n]));
    return map;
  }, [graph.entityNodes]);

  if (!selection) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-xl border px-6 py-10 text-center"
        style={{
          backgroundColor: "var(--ci-subtle)",
          borderColor: "var(--ci-border)",
        }}
      >
        <Link2
          className="h-6 w-6"
          style={{ color: "var(--ci-accent)" }}
        />
        <p
          className="mt-2 text-sm font-semibold"
          style={{ color: "var(--ci-text)" }}
        >
          Select a node or connection in the graph
        </p>
        <p
          className="mt-1 max-w-sm text-xs"
          style={{ color: "var(--ci-text-secondary)" }}
        >
          Click any customer, device, IP address, beneficiary, transaction, or
          relationship line to inspect its supporting evidence.
        </p>
      </div>
    );
  }

  // Case 1: Selected Edge
  if (selection.kind === "edge") {
    const edge =
      graph.entityEdges.find((e) => e.id === selection.id) ??
      graph.customerEdges.find((e) => e.id === selection.id);

    if (!edge) {
      return (
        <p className="text-xs" style={{ color: "var(--ci-text-secondary)" }}>
          Selected connection is no longer in the current graph.
        </p>
      );
    }

    const sourceNode = nodeMap.get(edge.source);
    const targetNode = nodeMap.get(edge.target);

    const connectedCustomers = [sourceNode, targetNode].filter(
      (n): n is NonNullable<typeof n> =>
        Boolean(n && n.entityType === "customer"),
    );

    const relatedTransactions = graph.entityNodes.filter(
      (n) =>
        n.entityType === "transaction" &&
        (n.customerId === edge.source ||
          n.customerId === edge.target ||
          n.id === edge.source ||
          n.id === edge.target),
    );

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span
              className="inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: "var(--ci-accent-soft)",
                color: "var(--ci-accent)",
              }}
            >
              Relationship · {edge.relationshipType}
            </span>
            <h3
              className="mt-1.5 text-sm font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              {sourceNode?.label ?? edge.source} →{" "}
              {targetNode?.label ?? edge.target}
            </h3>
            <p
              className="break-all text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Connection ID: {edge.id}
            </p>
          </div>
          {connectedCustomers[0]?.customerId ? (
            <Link
              href={`/customers/${encodeURIComponent(connectedCustomers[0].customerId)}`}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              <span>Open Customer Profile</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem label="Entity Type" value="Relationship Edge" />
          <DetailItem label="Relationship Type" value={edge.relationshipType} />
          <DetailItem
            label="Shared Attribute / Evidence"
            value={edge.sharedAttribute || "Not specified"}
          />
          <DetailItem
            label="First Observed Date"
            value={formatDate(edge.detectedAt)}
          />
          <DetailItem
            label="Last Observed Date"
            value={formatDate(edge.detectedAt)}
          />
          <DetailItem
            label="Record Source"
            value={
              edge.origin === "STORED"
                ? "Stored relationship"
                : "Detected from live records"
            }
          />
        </div>

        {connectedCustomers.length > 0 ? (
          <div>
            <h4
              className="mb-2 text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Connected Customer(s)
            </h4>
            <div className="flex flex-wrap gap-2">
              {connectedCustomers.map((cust) => (
                <div
                  key={cust.id}
                  className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: "var(--ci-subtle)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectNode(cust.id)}
                    className="font-semibold hover:underline cursor-pointer"
                    style={{ color: "var(--ci-text)" }}
                  >
                    {cust.label} ({cust.externalId ?? cust.id})
                  </button>
                  <Link
                    href={`/customers/${encodeURIComponent(cust.customerId ?? cust.id)}`}
                    className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                    style={{ color: "var(--ci-accent)" }}
                  >
                    <span>Profile</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {relatedTransactions.length > 0 ? (
          <div>
            <h4
              className="mb-2 text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Related Transactions ({relatedTransactions.length})
            </h4>
            <div className="space-y-1.5">
              {relatedTransactions.slice(0, 5).map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onSelectNode(tx.id)}
                  className="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-opacity hover:opacity-85 cursor-pointer"
                  style={{
                    backgroundColor: "var(--ci-subtle)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <span className="font-medium" style={{ color: "var(--ci-text)" }}>
                    {tx.label} · {tx.sublabel}
                  </span>
                  <span style={{ color: "var(--ci-text-secondary)" }}>
                    Risk {tx.riskScore}/100
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // Case 2: Selected Node
  const node = nodeMap.get(selection.id);
  if (!node) {
    return (
      <p className="text-xs" style={{ color: "var(--ci-text-secondary)" }}>
        Selected entity is no longer in the current graph.
      </p>
    );
  }

  const inspector = graph.nodeDetails[node.id];
  const adjacentEdges = graph.entityEdges.filter(
    (e) => e.source === node.id || e.target === node.id,
  );

  const connectedCustomerIds = new Set<string>();
  if (node.entityType === "customer" && node.customerId) {
    connectedCustomerIds.add(node.customerId);
  }
  for (const edge of adjacentEdges) {
    const otherId = edge.source === node.id ? edge.target : edge.source;
    const other = nodeMap.get(otherId);
    if (other?.entityType === "customer" && other.customerId) {
      connectedCustomerIds.add(other.customerId);
    }
  }
  const connectedCustomers = Array.from(connectedCustomerIds)
    .map((id) => nodeMap.get(id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n));

  const relationshipTypes = Array.from(
    new Set(adjacentEdges.map((e) => e.relationshipType)),
  );

  const firstObserved =
    inspector?.firstSeen ??
    (typeof node.attributes.firstSeenAt === "string"
      ? node.attributes.firstSeenAt
      : typeof node.attributes.addedAt === "string"
        ? node.attributes.addedAt
        : typeof node.attributes.timestamp === "string"
          ? node.attributes.timestamp
          : adjacentEdges
              .map((e) => e.detectedAt)
              .sort()[0]);

  const lastObserved =
    inspector?.lastSeen ??
    (typeof node.attributes.lastSeenAt === "string"
      ? node.attributes.lastSeenAt
      : typeof node.attributes.timestamp === "string"
        ? node.attributes.timestamp
        : adjacentEdges
            .map((e) => e.detectedAt)
            .sort()
            .at(-1));

  const relatedTransactions = graph.entityNodes.filter((n) => {
    if (n.entityType !== "transaction") return false;
    if (node.entityType === "transaction") return n.id === node.id;
    return adjacentEdges.some((e) => e.source === n.id || e.target === n.id);
  });

  const primaryCustomerId =
    node.entityType === "customer"
      ? node.customerId ?? node.id
      : connectedCustomers[0]?.customerId ?? connectedCustomers[0]?.id;

  const evidencePoints: string[] = [];
  if (node.isHub) {
    evidencePoints.push(
      `Hub entity connected to ${connectedCustomers.length} customer account(s).`,
    );
  }
  for (const edge of adjacentEdges.slice(0, 4)) {
    const otherId = edge.source === node.id ? edge.target : edge.source;
    const otherLabel = nodeMap.get(otherId)?.label ?? otherId;
    evidencePoints.push(
      `${edge.relationshipType} with ${otherLabel} (${edge.sharedAttribute})`,
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: "var(--ci-accent-soft)",
                color: "var(--ci-accent)",
              }}
            >
              {formatEntityType(node.entityType)}
            </span>
            <span
              className="rounded-md border px-2 py-0.5 text-[11px] font-medium"
              style={{
                borderColor: "var(--ci-border)",
                color: "var(--ci-text-secondary)",
              }}
            >
              Risk {node.riskScore}/100 ({node.riskLevel})
            </span>
          </div>
          <h3
            className="mt-1.5 text-base font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            {node.label}
          </h3>
          <p className="text-xs" style={{ color: "var(--ci-text-secondary)" }}>
            Entity ID: {node.externalId ?? node.id}
            {node.sublabel ? ` · ${node.sublabel}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {node.entityType === "customer" && node.customerId ? (
            <button
              type="button"
              disabled={loadingExpansion}
              onClick={() => onExpandCustomerNode(node.customerId!)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-subtle)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              <Expand className="h-3.5 w-3.5" />
              <span>{loadingExpansion ? "Expanding…" : "Expand Node"}</span>
            </button>
          ) : null}

          {primaryCustomerId ? (
            <Link
              href={`/customers/${encodeURIComponent(primaryCustomerId)}`}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              <span>Open Customer Profile</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
      </div>

      {/* Key Structured Attributes */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <DetailItem label="Entity Name / ID" value={`${node.label} (${node.externalId ?? node.id})`} />
        <DetailItem label="Entity Type" value={formatEntityType(node.entityType)} />
        <DetailItem
          label="Relationship Type(s)"
          value={
            relationshipTypes.length > 0
              ? relationshipTypes.join(", ")
              : "No relationships recorded"
          }
        />
        <DetailItem
          label="First Observed Date"
          value={formatDate(firstObserved)}
        />
        <DetailItem
          label="Last Observed Date"
          value={formatDate(lastObserved)}
        />
        <DetailItem
          label="Connected Customers"
          value={`${connectedCustomers.length} account(s)`}
        />
      </div>

      {/* Connected Customers list */}
      {connectedCustomers.length > 0 ? (
        <div>
          <h4
            className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            <User className="h-3.5 w-3.5" />
            <span>Connected Customer(s)</span>
          </h4>
          <div className="flex flex-wrap gap-2">
            {connectedCustomers.map((cust) => (
              <div
                key={cust.id}
                className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs"
                style={{
                  backgroundColor: "var(--ci-subtle)",
                  borderColor: "var(--ci-border)",
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelectNode(cust.id)}
                  className="font-semibold hover:underline cursor-pointer"
                  style={{ color: "var(--ci-text)" }}
                >
                  {cust.label} ({cust.externalId ?? cust.id})
                </button>
                <Link
                  href={`/customers/${encodeURIComponent(cust.customerId ?? cust.id)}`}
                  className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                  style={{ color: "var(--ci-accent)" }}
                >
                  <span>Profile</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Supporting Evidence */}
      <div>
        <h4
          className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide"
          style={{ color: "var(--ci-text-secondary)" }}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>Supporting Evidence</span>
        </h4>
        {evidencePoints.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--ci-text-secondary)" }}>
            No additional relationship evidence recorded for this entity.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {evidencePoints.map((ev, idx) => (
              <li
                key={idx}
                className="rounded-lg border px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--ci-subtle)",
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text)",
                }}
              >
                {ev}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Related Transactions */}
      <div>
        <h4
          className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide"
          style={{ color: "var(--ci-text-secondary)" }}
        >
          <ArrowRightLeft className="h-3.5 w-3.5" />
          <span>Related Transactions</span>
        </h4>
        {relatedTransactions.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--ci-text-secondary)" }}>
            No flagged or high-risk transactions linked directly to this node in
            the current graph.
          </p>
        ) : (
          <div className="space-y-1.5">
            {relatedTransactions.map((tx) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => onSelectNode(tx.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-opacity hover:opacity-85 cursor-pointer"
                style={{
                  backgroundColor: "var(--ci-subtle)",
                  borderColor: "var(--ci-border)",
                }}
              >
                <span className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {tx.label} · {tx.sublabel}
                </span>
                <span style={{ color: "var(--ci-text-secondary)" }}>
                  {formatDate(
                    typeof tx.attributes.timestamp === "string"
                      ? tx.attributes.timestamp
                      : undefined,
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="rounded-lg border px-3 py-2.5"
      style={{
        backgroundColor: "var(--ci-subtle)",
        borderColor: "var(--ci-border)",
      }}
    >
      <p
        className="text-[11px] font-medium"
        style={{ color: "var(--ci-text-secondary)" }}
      >
        {label}
      </p>
      <p
        className="mt-0.5 break-words text-xs font-semibold"
        style={{ color: "var(--ci-text)" }}
      >
        {value}
      </p>
    </div>
  );
}
