import { apiClient } from "@/lib/apiClient";
import { mapRiskLevel } from "@/services/api/riskpulse";
import type {
  FraudNetworkCluster,
  FraudNetworkEntityNode,
  FraudNetworkHub,
  FraudNetworkNodeInspector,
  FraudNetworkRelationEdge,
  LiveFraudNetworkGraph,
  NetworkCustomerOption,
  NetworkEntityKind,
  SavedNetworkSnapshot,
} from "./types";

interface BackendCustomerListItem {
  id: string;
  externalId: string;
  fullName: string;
  email: string;
  riskScore: number;
  riskLevel: string;
  isFlagged: boolean;
}

interface BackendNetworkGraphDto {
  rootCustomerId: string;
  depth: number;
  nodes: Array<{
    id: string;
    externalId: string;
    label: string;
    email: string;
    riskScore: number;
    riskLevel: string;
    isFlagged: boolean;
    isRoot: boolean;
  }>;
  edges: FraudNetworkRelationEdge[];
  entityNodes: Array<{
    id: string;
    entityType: NetworkEntityKind;
    label: string;
    sublabel?: string;
    riskScore: number;
    riskLevel: string;
    customerId?: string;
    externalId?: string;
    isRoot?: boolean;
    isHub?: boolean;
    degree: number;
    attributes?: Record<string, unknown>;
  }>;
  entityEdges: FraudNetworkRelationEdge[];
  clusters: Array<{
    clusterId: string;
    label: string;
    memberCustomerIds: string[];
    memberCount: number;
    sharedAttributes: string[];
    independentSignalTypes: string[];
    combinedRiskScore: number;
    riskLevel: string;
    explanation: string;
  }>;
  hubs: FraudNetworkHub[];
  nodeDetails: Record<string, FraudNetworkNodeInspector>;
  networkRisk: {
    suspicionScore: number;
    riskLevel: string;
    independentSignalsCount: number;
    summary: string;
  };
  metadata: {
    nodeCount: number;
    edgeCount: number;
    entityNodeCount: number;
    entityEdgeCount: number;
    clusterCount: number;
    hubCount: number;
    isStandaloneProofOfFraud: false;
    disclaimer: string;
  };
}

export async function fetchNetworkCustomers(
  signal?: AbortSignal,
): Promise<NetworkCustomerOption[]> {
  const res = await apiClient.get<{ items: BackendCustomerListItem[] }>(
    "/customers",
    {
      params: { limit: 100 },
      timeoutMs: 25000,
      signal,
    },
  );

  return (res.data.items ?? []).map((item) => ({
    id: item.id,
    externalId: item.externalId,
    fullName: item.fullName,
    email: item.email,
    riskScore: Math.round(item.riskScore ?? 0),
    riskLevel: mapRiskLevel(item.riskLevel),
    isFlagged: Boolean(item.isFlagged),
  }));
}

export async function fetchLiveCustomerNetwork(
  customerId: string,
  options: {
    depth?: 1 | 2;
    expand?: string[];
    signal?: AbortSignal;
  } = {},
): Promise<LiveFraudNetworkGraph> {
  const res = await apiClient.get<BackendNetworkGraphDto>(
    `/network/${encodeURIComponent(customerId)}`,
    {
      params: {
        depth: options.depth ?? 1,
        expand:
          options.expand && options.expand.length > 0
            ? options.expand.join(",")
            : undefined,
      },
      timeoutMs: 25000,
      signal: options.signal,
    },
  );

  const d = res.data;

  const entityNodes: FraudNetworkEntityNode[] = (d.entityNodes ?? []).map(
    (node) => ({
      id: node.id,
      entityType: node.entityType,
      label: node.label,
      sublabel: node.sublabel,
      riskScore: Math.round(node.riskScore ?? 0),
      riskLevel: mapRiskLevel(node.riskLevel),
      customerId: node.customerId,
      externalId: node.externalId,
      isRoot: node.isRoot,
      isHub: node.isHub,
      degree: node.degree ?? 0,
      attributes: node.attributes ?? {},
    }),
  );

  const clusters: FraudNetworkCluster[] = (d.clusters ?? []).map((cl) => ({
    ...cl,
    combinedRiskScore: Math.round(cl.combinedRiskScore ?? 0),
    riskLevel: mapRiskLevel(cl.riskLevel),
  }));

  return {
    rootCustomerId: d.rootCustomerId,
    depth: d.depth ?? options.depth ?? 1,
    customerNodes: (d.nodes ?? []).map((n) => ({
      id: n.id,
      externalId: n.externalId,
      label: n.label,
      email: n.email,
      riskScore: Math.round(n.riskScore ?? 0),
      riskLevel: mapRiskLevel(n.riskLevel),
      isFlagged: Boolean(n.isFlagged),
      isRoot: Boolean(n.isRoot),
    })),
    customerEdges: d.edges ?? [],
    entityNodes,
    entityEdges: d.entityEdges ?? [],
    clusters,
    hubs: d.hubs ?? [],
    nodeDetails: d.nodeDetails ?? {},
    networkRisk: {
      suspicionScore: Math.round(d.networkRisk?.suspicionScore ?? 0),
      riskLevel: mapRiskLevel(d.networkRisk?.riskLevel ?? "LOW"),
      independentSignalsCount: d.networkRisk?.independentSignalsCount ?? 0,
      summary: d.networkRisk?.summary ?? "",
    },
    metadata: d.metadata,
  };
}

export async function fetchLiveNetworkHistory(
  customerId: string,
  signal?: AbortSignal,
): Promise<SavedNetworkSnapshot[]> {
  const res = await apiClient.get<{ items: SavedNetworkSnapshot[] }>(
    `/network/${encodeURIComponent(customerId)}/history`,
    { timeoutMs: 20000, signal },
  );
  return res.data.items ?? [];
}

export async function saveLiveNetworkSnapshot(
  customerId: string,
  payload?: { title?: string; summary?: string },
): Promise<SavedNetworkSnapshot> {
  const res = await apiClient.post<{ snapshot: SavedNetworkSnapshot }>(
    `/network/${encodeURIComponent(customerId)}/history`,
    payload ?? {},
    { timeoutMs: 25000 },
  );
  return res.data.snapshot;
}

export async function exportLiveNetworkReport(
  customerId: string,
  format: "json" | "csv",
): Promise<{ filename: string; content: string; mimeType: string }> {
  const res = await apiClient.get<{
    filename: string;
    content: string;
    mimeType: string;
  }>(`/network/${encodeURIComponent(customerId)}/export`, {
    params: { format },
    timeoutMs: 25000,
  });
  return res.data;
}

export function buildLocalCsvFromGraph(graph: LiveFraudNetworkGraph): string {
  const header =
    "edgeId,source,target,relationshipType,sharedAttribute,confidenceScore,origin,detectedAt";
  const rows = graph.entityEdges.map((edge) =>
    [
      edge.id,
      edge.source,
      edge.target,
      edge.relationshipType,
      `"${(edge.sharedAttribute ?? "").replace(/"/g, '""')}"`,
      edge.confidenceScore,
      edge.origin,
      edge.detectedAt,
    ].join(","),
  );
  return [header, ...rows].join("\n");
}
