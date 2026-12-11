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

export interface InvestigationCase extends Omit<InvestigationActivityItem, "status"> {
  status: CaseWorkflowStatus;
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
  | "device"
  | "ip"
  | "beneficiary"
  | "merchant";

export interface FraudNetworkNode {
  id: string;
  label: string;
  entityType: NetworkEntityType;
  riskLevel: RiskLevel;
  riskScore: number;
  metadata?: Record<string, string | number>;
}

export interface FraudNetworkEdge {
  id: string;
  source: string;
  target: string;
  relationship: string;
  weight: number;
  flagged: boolean;
}

export interface FraudNetworkGraph {
  nodes: FraudNetworkNode[];
  edges: FraudNetworkEdge[];
  isSynthetic?: boolean;
}

export interface MuleClusterIndicator {
  clusterId: string;
  label: string;
  accountIds: string[];
  fanInCount: number;
  fanOutCount: number;
  passThroughRatio: number;
  avgHoldMinutes: number;
  riskScore: number;
  riskLevel: RiskLevel;
  indicators: RiskIndicator[];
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
  citedIds?: string[];
  mode?: "llm_proxy" | "local_evidence_synthesis";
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
