export type NetworkEntityKind =
  | "customer"
  | "device"
  | "ip"
  | "beneficiary"
  | "transaction";

export type NetworkRiskTier = "low" | "medium" | "high" | "critical";

export interface NetworkCustomerOption {
  id: string;
  externalId: string;
  fullName: string;
  email: string;
  riskScore: number;
  riskLevel: NetworkRiskTier;
  isFlagged: boolean;
}

export interface FraudNetworkEntityNode {
  id: string;
  entityType: NetworkEntityKind;
  label: string;
  sublabel?: string;
  riskScore: number;
  riskLevel: NetworkRiskTier;
  customerId?: string;
  externalId?: string;
  isRoot?: boolean;
  isHub?: boolean;
  degree: number;
  attributes: Record<string, unknown>;
}

export interface FraudNetworkRelationEdge {
  id: string;
  source: string;
  target: string;
  relationshipType: string;
  sharedAttribute: string;
  confidenceScore: number;
  origin: "STORED" | "DYNAMIC";
  detectedAt: string;
}

export interface FraudNetworkCluster {
  clusterId: string;
  label: string;
  memberCustomerIds: string[];
  memberCount: number;
  sharedAttributes: string[];
  independentSignalTypes: string[];
  combinedRiskScore: number;
  riskLevel: NetworkRiskTier;
  explanation: string;
}

export interface FraudNetworkHub {
  hubId: string;
  entityType: Exclude<NetworkEntityKind, "transaction">;
  label: string;
  connectedCustomerCount: number;
  connectedCustomerIds: string[];
  riskScore: number;
  reasons: string[];
}

export interface FraudNetworkNodeInspector {
  nodeId: string;
  entityType: NetworkEntityKind;
  title: string;
  subtitle: string;
  score: number;
  firstSeen?: string;
  lastSeen?: string;
  devices: Array<{
    id: string;
    fingerprintHash: string;
    deviceName: string | null;
    os: string | null;
    browser: string | null;
    isTrusted: boolean;
    firstSeenAt: string;
    lastSeenAt: string;
  }>;
  identities: Array<{
    id: string;
    externalId: string;
    fullName: string;
    email: string;
    riskScore: number;
    riskLevel: string;
  }>;
  ipAddresses: Array<{
    ip: string;
    occurrences: number;
    countries: string[];
  }>;
  geoPoints: Array<{
    location: string;
    country: string;
    timestamp: string;
  }>;
  events: Array<{
    id: string;
    timestamp: string;
    title: string;
    category: string;
    score: number;
    transactionId?: string;
  }>;
}

export interface LiveFraudNetworkGraph {
  rootCustomerId: string;
  depth: number;
  customerNodes: Array<{
    id: string;
    externalId: string;
    label: string;
    email: string;
    riskScore: number;
    riskLevel: NetworkRiskTier;
    isFlagged: boolean;
    isRoot: boolean;
  }>;
  customerEdges: FraudNetworkRelationEdge[];
  entityNodes: FraudNetworkEntityNode[];
  entityEdges: FraudNetworkRelationEdge[];
  clusters: FraudNetworkCluster[];
  hubs: FraudNetworkHub[];
  nodeDetails: Record<string, FraudNetworkNodeInspector>;
  networkRisk: {
    suspicionScore: number;
    riskLevel: NetworkRiskTier;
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

export interface SavedNetworkSnapshot {
  id: string;
  rootCustomerId: string;
  title: string;
  summary: string;
  nodeCount: number;
  edgeCount: number;
  clusterCount: number;
  hubCount: number;
  suspicionScore: number;
  createdAt: string;
  actorUser?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
}

export interface NetworkHistoryEvent {
  id: string;
  timestamp: string;
  entityName: string;
  entityId?: string;
  edgeId?: string;
  relatedNodeIds: string[];
  relationshipType: string;
  category: "connection" | "transaction" | "snapshot" | "cluster";
  summary: string;
}

export type GraphSelection =
  | { kind: "node"; id: string }
  | { kind: "edge"; id: string }
  | null;

export type DetailsTabId = "details" | "clusters" | "history";
