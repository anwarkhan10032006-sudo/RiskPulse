import type { CustomerIntelligenceContract } from "@/types/integrations";
import type {
  InvestigationActivityItem,
  RiskIndicator,
  RiskLevel,
} from "@/types/risk";

export type CaseWorkflowStatus =
  | "open"
  | "in_progress"
  | "escalated"
  | "closed_cleared"
  | "closed_confirmed";

export interface CaseNote {
  id: string;
  author: string;
  content: string;
  createdAt: string;
}

export interface CaseAuditEntry {
  id: string;
  action: string;
  actor: string;
  timestamp: string;
  details?: string;
}

export interface CaseStatusHistoryEntry {
  id: string;
  fromStatus?: string | null;
  toStatus: string;
  reason?: string | null;
  createdAt: string;
  actor?: { id: string; name: string; role: string } | null;
}

export interface CaseEvidenceAttachment {
  id: string;
  title: string;
  entityType: "TRANSACTION" | "DEVICE" | "ALERT" | "NETWORK" | "DOCUMENT" | "NOTE";
  entityId: string;
  notes?: string | null;
  addedAt: string;
}

export interface InvestigationCase extends Omit<InvestigationActivityItem, "status"> {
  status: CaseWorkflowStatus;
  assignedToId?: string | null;
  dueAt?: string | null;
  escalatedAt?: string | null;
  escalationReason?: string | null;
  closureReason?: string | null;
  reviewStatus?: string | null;
  reviewNotes?: string | null;
  reviewedAt?: string | null;
  reviewedByName?: string | null;
  relatedCases?: Array<{
    id: string;
    caseNumber: string;
    title: string;
    status: string;
    priority: string;
  }>;
  evidenceAttachments?: CaseEvidenceAttachment[];
  statusHistory?: CaseStatusHistoryEntry[];
  summary: string;
  linkedAccountIds: string[];
  linkedTransactionIds: string[];
  indicators: RiskIndicator[];
  notes: CaseNote[];
  auditTrail: CaseAuditEntry[];
  customerIntelligence?: CustomerIntelligenceContract;
  createdAt: string;
}

export type SharedAttributeType =
  | "device"
  | "ip"
  | "phone"
  | "beneficiary"
  | "funding_source";

export type RelationshipStrength = "strong" | "moderate" | "weak";

export interface CrossAccountLink {
  id: string;
  sourceAccountId: string;
  targetAccountId: string;
  targetCustomerName: string;
  sharedAttributeType: SharedAttributeType;
  /** Masked identifier only (never expose raw secrets or full PII). */
  attributeValueMasked: string;
  confidence: number;
  strength?: RelationshipStrength;
  riskLevel: RiskLevel;
  detectedAt: string;
  isSynthetic?: boolean;
}

export type NetworkEntityType =
  | "account"
  | "customer"
  | "device"
  | "ip"
  | "beneficiary"
  | "transaction"
  | "merchant";

export interface FraudNetworkNode {
  id: string;
  label: string;
  sublabel?: string;
  entityType: NetworkEntityType;
  riskLevel: RiskLevel;
  riskScore: number;
  customerId?: string;
  externalId?: string;
  isRoot?: boolean;
  isHub?: boolean;
  degree?: number;
  metadata?: Record<string, string | number>;
}

export interface FraudNetworkEdge {
  id: string;
  source: string;
  target: string;
  relationship: string;
  sharedAttribute?: string;
  weight: number;
  flagged: boolean;
  detectedAt?: string;
  origin?: "STORED" | "DYNAMIC";
}

export interface FraudNetworkClusterSummary {
  clusterId: string;
  label: string;
  memberCustomerIds: string[];
  memberCount: number;
  sharedAttributes: string[];
  independentSignalTypes: string[];
  combinedRiskScore: number;
  riskLevel: RiskLevel;
  explanation: string;
}

export interface FraudNetworkHubSummary {
  hubId: string;
  entityType: string;
  label: string;
  connectedCustomerCount: number;
  connectedCustomerIds: string[];
  riskScore: number;
  reasons: string[];
}

export interface FraudNetworkNodeDetail {
  nodeId: string;
  entityType: string;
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
  ipAddresses: Array<{ ip: string; occurrences: number; countries: string[] }>;
  geoPoints: Array<{ location: string; country: string; timestamp: string }>;
  events: Array<{
    id: string;
    timestamp: string;
    title: string;
    category: string;
    score: number;
    transactionId?: string;
  }>;
}

export interface NetworkInvestigationSnapshot {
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
  actorUser?: { id: string; name: string; email: string; role: string } | null;
}

export interface FraudNetworkGraph {
  rootCustomerId?: string;
  depth?: number;
  nodes: FraudNetworkNode[];
  edges: FraudNetworkEdge[];
  entityNodes?: FraudNetworkNode[];
  entityEdges?: FraudNetworkEdge[];
  clusters?: FraudNetworkClusterSummary[];
  hubs?: FraudNetworkHubSummary[];
  nodeDetails?: Record<string, FraudNetworkNodeDetail>;
  networkRisk?: {
    suspicionScore: number;
    riskLevel: RiskLevel;
    independentSignalsCount: number;
    summary: string;
  };
  disclaimer?: string;
  isSynthetic?: boolean;
}

export interface MuleFlowLink {
  id: string;
  sourceId: string;
  sourceLabel: string;
  targetId: string;
  targetLabel: string;
  targetType: "customer" | "beneficiary";
  amount: number;
  currency: string;
  channel: string;
  timestamp: string;
  riskScore: number;
}

export interface MuleChainSummary {
  chainId: string;
  patternType: string;
  hops: string[];
  hopLabels: string[];
  totalAmount: number;
  currency: string;
  spanMinutes: number;
  description: string;
}

export interface MuleClusterIndicator {
  clusterId: string;
  label: string;
  primaryCustomerId?: string;
  accountIds: string[];
  customerNames?: Array<{ id: string; externalId: string; fullName: string }>;
  intermediaryAccounts?: Array<{
    accountNumber: string;
    name: string;
    bankCode: string;
    senderCount: number;
    totalVolume: number;
  }>;
  fanInCount: number;
  fanOutCount: number;
  passThroughRatio: number;
  avgHoldMinutes: number;
  riskScore: number;
  riskLevel: RiskLevel;
  indicators: RiskIndicator[];
  chains?: MuleChainSummary[];
  flows?: MuleFlowLink[];
  isSynthetic?: boolean;
}

export interface AttackReplayEvent {
  id: string;
  incidentId: string;
  stepOrder: number;
  timestamp: string;
  eventType: string;
  actorId: string;
  description: string;
  riskDelta: number;
  cumulativeRiskScore: number;
  evidenceSource?: string;
  metadata: Record<string, string | number>;
}

export interface AttackReplayTimeline {
  incidentId: string;
  title: string;
  events: AttackReplayEvent[];
  isSynthetic?: boolean;
}

export type VerificationActionType =
  | "step_up_liveness"
  | "document_recheck"
  | "manual_review"
  | "customer_outreach";

export type RecommendationDecisionStatus =
  | "pending"
  | "accepted"
  | "dismissed";

/**
 * Advisory-only verification recommendations.
 * Never auto-blocks a transaction or declares a customer guilty.
 */
export interface VerificationRecommendation {
  id: string;
  targetAccountId: string;
  customerId: string;
  transactionId?: string;
  caseId?: string;
  confidence?: number;
  recommendedAction: VerificationActionType;
  rationale: string;
  priority: RiskLevel;
  indicators: RiskIndicator[];
  status: RecommendationDecisionStatus;
  createdAt: string;
  isSynthetic?: boolean;
}

export interface CopilotMessage {
  id: string;
  role: "investigator" | "assistant";
  content: string;
  facts?: string[];
  inferences?: string[];
  recommendations?: string[];
  missingEvidence?: string[];
  engineLabel?: string;
  citedIds?: string[];
  mode?: "llm_proxy" | "local_evidence_synthesis" | "DETERMINISTIC_GROUNDED_ASSISTANT";
  timestamp: string;
  /** Copilot outputs are strictly advisory and require investigator verification. */
  isAdvisory: true;
}

export interface CopilotQueryPayload {
  caseId?: string;
  customerId?: string;
  prompt: string;
  contextSnapshot?: {
    caseSummary?: string;
    transactionIds?: string[];
    linkedAccounts?: string[];
    indicators?: string[];
    replayEvents?: string[];
  };
}

export interface CopilotQueryResponse {
  reply: CopilotMessage;
  isSynthetic: boolean;
}
