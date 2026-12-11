import { env, hasConfiguredBackend } from "@/config/env";
import { getCustomerIntelligenceSignalSummary } from "@/features/customer-intelligence/services/customerIntelApi";
import {
  apiClient,
  isBackendUnavailableError,
} from "@/services/api/client";
import { mapRiskLevel } from "@/services/api/riskpulse";
import { ApiClientError } from "@/types/api";
import type {
  AttackReplayTimeline,
  CaseNote,
  CaseWorkflowStatus,
  CopilotQueryPayload,
  CopilotQueryResponse,
  CrossAccountLink,
  FraudNetworkGraph,
  InvestigationCase,
  MuleClusterIndicator,
  RecommendationDecisionStatus,
  SharedAttributeType,
  VerificationRecommendation,
} from "../types";
import {
  SYNTHETIC_ATTACK_REPLAY,
  SYNTHETIC_CROSS_ACCOUNT_LINKS,
  SYNTHETIC_FRAUD_NETWORK,
  SYNTHETIC_INVESTIGATION_CASES,
  SYNTHETIC_MULE_CLUSTERS,
  SYNTHETIC_VERIFICATION_RECOMMENDATIONS,
} from "../demo/investigationDemo";

export const BACKEND_INVESTIGATION_ENDPOINTS = {
  cases: "/cases",
  caseDetail: (id: string) => `/cases/${encodeURIComponent(id)}`,
  caseNotes: (id: string) => `/cases/${encodeURIComponent(id)}/notes`,
  network: (customerId: string) => `/network/${encodeURIComponent(customerId)}`,
} as const;

export const DRAFT_UNIMPLEMENTED_ENDPOINTS = {
  mules: "/fraud-intelligence/mules",
  replay: (incidentId: string) =>
    `/fraud-intelligence/replay/${encodeURIComponent(incidentId)}`,
  recommendations: "/fraud-intelligence/recommendations",
  recommendationDecision: (id: string) =>
    `/fraud-intelligence/recommendations/${encodeURIComponent(id)}/decision`,
  copilotQuery: "/fraud-intelligence/copilot/query",
} as const;

interface BackendCaseDto {
  id: string;
  caseNumber: string;
  customerId: string;
  title: string;
  summary: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  customer?: {
    id: string;
    externalId: string;
    fullName: string;
    riskScore?: number;
    riskLevel?: string;
  };
  assignedTo?: {
    id: string;
    name: string;
    email: string;
  } | null;
  notes?: Array<{
    id: string;
    content: string;
    createdAt: string;
    author?: { id: string; name: string };
  }>;
  feedback?: Array<{
    id: string;
    isTruePositive: boolean;
    reason: string;
    createdAt: string;
    investigator?: { id: string; name: string };
  }>;
}

interface BackendNetworkResponseDto {
  rootCustomerId: string;
  nodes: Array<{
    id: string;
    externalId: string;
    label: string;
    riskScore: number;
    riskLevel: string;
    isRoot: boolean;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    relationshipType: string;
    sharedAttribute: string;
    confidenceScore: number;
    detectedAt: string;
  }>;
}

const caseNumberToBackendId = new Map<string, string>();

function mapBackendCaseStatus(status: string): CaseWorkflowStatus {
  const upper = status.toUpperCase();
  if (upper === "IN_PROGRESS") return "in_progress";
  if (upper === "ESCALATED") return "escalated";
  if (upper === "CLOSED_FALSE_POSITIVE") return "closed_cleared";
  if (upper === "CLOSED_CONFIRMED_FRAUD") return "closed_confirmed";
  return "open";
}

function toBackendCaseStatus(
  status: CaseWorkflowStatus,
): "OPEN" | "IN_PROGRESS" | "ESCALATED" | "CLOSED_FALSE_POSITIVE" | "CLOSED_CONFIRMED_FRAUD" {
  if (status === "in_progress") return "IN_PROGRESS";
  if (status === "escalated") return "ESCALATED";
  if (status === "closed_cleared") return "CLOSED_FALSE_POSITIVE";
  if (status === "closed_confirmed") return "CLOSED_CONFIRMED_FRAUD";
  return "OPEN";
}

async function resolveBackendCaseId(caseIdOrNumber: string): Promise<string> {
  const cached = caseNumberToBackendId.get(caseIdOrNumber);
  if (cached) return cached;

  const listRes = await apiClient.get<{ items: BackendCaseDto[] }>(
    BACKEND_INVESTIGATION_ENDPOINTS.cases,
    { params: { limit: 100 } },
  );
  for (const item of listRes.data.items) {
    caseNumberToBackendId.set(item.caseNumber, item.id);
    caseNumberToBackendId.set(item.id, item.id);
  }
  return caseNumberToBackendId.get(caseIdOrNumber) ?? caseIdOrNumber;
}

function mapBackendCase(dto: BackendCaseDto): InvestigationCase {
  caseNumberToBackendId.set(dto.caseNumber, dto.id);
  caseNumberToBackendId.set(dto.id, dto.id);

  const notes: CaseNote[] = (dto.notes ?? []).map((n) => ({
    id: n.id,
    author: n.author?.name ?? "Investigator",
    content: n.content,
    createdAt: n.createdAt,
  }));

  const auditTrail = (dto.feedback ?? []).map((f) => ({
    id: f.id,
    action: f.isTruePositive ? "CONFIRMED_TRUE_POSITIVE" : "MARKED_FALSE_POSITIVE",
    actor: f.investigator?.name ?? "Investigator",
    timestamp: f.createdAt,
    details: f.reason,
  }));

  return {
    id: dto.id,
    caseId: dto.caseNumber,
    title: dto.title,
    summary: dto.summary,
    customerId: dto.customerId,
    customerName: dto.customer?.fullName ?? dto.customerId,
    assignee: dto.assignedTo?.name ?? "Unassigned",
    status: mapBackendCaseStatus(dto.status),
    severity: mapRiskLevel(dto.priority),
    linkedAccountIds: [dto.customer?.externalId ?? dto.customerId],
    linkedTransactionIds: [],
    indicators: [],
    notes,
    auditTrail,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    isSynthetic: false,
  };
}

async function withDemoFallback<T>(
  remoteCall: () => Promise<T>,
  demoFactory: () => T,
  fallbackOn404 = false,
): Promise<T> {
  if (!hasConfiguredBackend()) {
    if (env.enableDemoData) {
      return demoFactory();
    }
    throw new Error("Backend API is not configured and demo data is disabled.");
  }

  try {
    return await remoteCall();
  } catch (error) {
    const isMissingRoute =
      fallbackOn404 && error instanceof ApiClientError && error.status === 404;
    if ((isBackendUnavailableError(error) || isMissingRoute) && env.enableDemoData) {
      return demoFactory();
    }
    throw error;
  }
}

export async function fetchInvestigationCases(): Promise<{
  items: InvestigationCase[];
  isSynthetic: boolean;
}> {
  return withDemoFallback<{
    items: InvestigationCase[];
    isSynthetic: boolean;
  }>(
    async () => {
      const response = await apiClient.get<{ items: BackendCaseDto[] }>(
        BACKEND_INVESTIGATION_ENDPOINTS.cases,
        { params: { limit: 100 } },
      );

      // Hydrate detail + Person 3 Customer Intelligence signals for top cases
      const hydrated = await Promise.all(
        response.data.items.map(async (c) => {
          let detailed = mapBackendCase(c);
          try {
            const [caseDetailRes, p3Signal] = await Promise.all([
              apiClient.get<{ case: BackendCaseDto }>(
                BACKEND_INVESTIGATION_ENDPOINTS.caseDetail(c.id),
              ),
              getCustomerIntelligenceSignalSummary(c.customerId).catch(() => null),
            ]);
            detailed = mapBackendCase(caseDetailRes.data.case);
            if (p3Signal) {
              detailed.customerIntelligence = p3Signal;
              detailed.indicators = p3Signal.explainableIndicators;
            }
          } catch {
            // Keep summary case record if detail enrichment fails
          }
          return detailed;
        }),
      );

      return {
        items: hydrated,
        isSynthetic: false,
      };
    },
    () => ({
      items: SYNTHETIC_INVESTIGATION_CASES,
      isSynthetic: true,
    }),
  );
}

export async function fetchInvestigationCaseById(caseId: string): Promise<{
  item: InvestigationCase | null;
  isSynthetic: boolean;
}> {
  return withDemoFallback<{ item: InvestigationCase | null; isSynthetic: boolean }>(
    async () => {
      const backendId = await resolveBackendCaseId(caseId);
      const response = await apiClient.get<{ case: BackendCaseDto }>(
        BACKEND_INVESTIGATION_ENDPOINTS.caseDetail(backendId),
      );
      const mapped = mapBackendCase(response.data.case);
      const p3Signal = await getCustomerIntelligenceSignalSummary(
        mapped.customerId,
      ).catch(() => null);
      if (p3Signal) {
        mapped.customerIntelligence = p3Signal;
        mapped.indicators = p3Signal.explainableIndicators;
      }
      return {
        item: mapped,
        isSynthetic: false,
      };
    },
    () => ({
      item:
        SYNTHETIC_INVESTIGATION_CASES.find(
          (c) => c.caseId.toLowerCase() === caseId.toLowerCase(),
        ) ?? null,
      isSynthetic: true,
    }),
  );
}

export async function updateInvestigationCaseStatus(
  caseId: string,
  status: CaseWorkflowStatus,
): Promise<{ ok: boolean; isSynthetic: boolean }> {
  return withDemoFallback<{ ok: boolean; isSynthetic: boolean }>(
    async () => {
      const backendId = await resolveBackendCaseId(caseId);
      await apiClient.patch(BACKEND_INVESTIGATION_ENDPOINTS.caseDetail(backendId), {
        status: toBackendCaseStatus(status),
      });
      return { ok: true, isSynthetic: false };
    },
    () => ({ ok: true, isSynthetic: true }),
  );
}

export async function addInvestigationCaseNote(
  caseId: string,
  content: string,
  author: string,
): Promise<{ note: CaseNote; isSynthetic: boolean }> {
  return withDemoFallback<{ note: CaseNote; isSynthetic: boolean }>(
    async () => {
      const backendId = await resolveBackendCaseId(caseId);
      const response = await apiClient.post<{
        note: {
          id: string;
          content: string;
          createdAt: string;
          author?: { name: string };
        };
      }>(BACKEND_INVESTIGATION_ENDPOINTS.caseNotes(backendId), { content });
      return {
        note: {
          id: response.data.note.id,
          author: response.data.note.author?.name ?? author,
          content: response.data.note.content,
          createdAt: response.data.note.createdAt,
        },
        isSynthetic: false,
      };
    },
    () => ({
      note: {
        id: `DEMO-NOTE-${Date.now()}`,
        author,
        content,
        createdAt: new Date().toISOString(),
      },
      isSynthetic: true,
    }),
  );
}

function mapSharedAttributeType(relType: string): SharedAttributeType {
  const upper = relType.toUpperCase();
  if (upper.includes("DEVICE")) return "device";
  if (upper.includes("IP")) return "ip";
  if (upper.includes("PHONE")) return "phone";
  if (upper.includes("BENEFICIARY")) return "beneficiary";
  return "funding_source";
}

export async function fetchCrossAccountLinkage(accountId: string): Promise<{
  links: CrossAccountLink[];
  isSynthetic: boolean;
}> {
  return withDemoFallback<{
    links: CrossAccountLink[];
    isSynthetic: boolean;
  }>(
    async () => {
      const response = await apiClient.get<BackendNetworkResponseDto>(
        BACKEND_INVESTIGATION_ENDPOINTS.network(accountId),
      );
      const nodeNames = new Map(
        response.data.nodes.map((n) => [n.id, n]),
      );
      const links: CrossAccountLink[] = response.data.edges.map((edge) => {
        const targetNode = nodeNames.get(edge.target);
        return {
          id: edge.id,
          sourceAccountId: edge.source,
          targetAccountId: edge.target,
          targetCustomerName: targetNode?.label ?? edge.target,
          sharedAttributeType: mapSharedAttributeType(edge.relationshipType),
          attributeValueMasked: edge.sharedAttribute,
          confidence: edge.confidenceScore,
          riskLevel: mapRiskLevel(targetNode?.riskLevel ?? "MEDIUM"),
          detectedAt: edge.detectedAt,
          isSynthetic: false,
        };
      });
      return { links, isSynthetic: false };
    },
    () => ({
      links: SYNTHETIC_CROSS_ACCOUNT_LINKS,
      isSynthetic: true,
    }),
  );
}

export async function fetchFraudNetwork(
  customerId?: string,
): Promise<FraudNetworkGraph> {
  if (!customerId) {
    return SYNTHETIC_FRAUD_NETWORK;
  }

  return withDemoFallback<FraudNetworkGraph>(
    async () => {
      const response = await apiClient.get<BackendNetworkResponseDto>(
        BACKEND_INVESTIGATION_ENDPOINTS.network(customerId),
      );
      return {
        nodes: response.data.nodes.map((n) => ({
          id: n.id,
          label: `${n.label} (${n.externalId})`,
          entityType: "account",
          riskLevel: mapRiskLevel(n.riskLevel),
          riskScore: Math.round(n.riskScore),
        })),
        edges: response.data.edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          relationship: e.relationshipType,
          weight: e.confidenceScore,
          flagged: e.confidenceScore >= 0.7,
        })),
        isSynthetic: false,
      };
    },
    () => SYNTHETIC_FRAUD_NETWORK,
  );
}

// Unsupported on origin/Backend yet: preserve labelled synthetic fallback
export async function fetchMuleClusters(): Promise<{
  clusters: MuleClusterIndicator[];
  isSynthetic: boolean;
}> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<MuleClusterIndicator[]>(
        DRAFT_UNIMPLEMENTED_ENDPOINTS.mules,
      );
      return {
        clusters: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => ({
      clusters: SYNTHETIC_MULE_CLUSTERS,
      isSynthetic: true,
    }),
    true,
  );
}

export async function fetchAttackReplay(
  incidentId: string,
): Promise<AttackReplayTimeline> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<AttackReplayTimeline>(
        DRAFT_UNIMPLEMENTED_ENDPOINTS.replay(incidentId),
      );
      return {
        ...response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => SYNTHETIC_ATTACK_REPLAY,
    true,
  );
}

export async function fetchVerificationRecommendations(): Promise<{
  items: VerificationRecommendation[];
  isSynthetic: boolean;
}> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<VerificationRecommendation[]>(
        DRAFT_UNIMPLEMENTED_ENDPOINTS.recommendations,
      );
      return {
        items: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => ({
      items: SYNTHETIC_VERIFICATION_RECOMMENDATIONS,
      isSynthetic: true,
    }),
    true,
  );
}

export async function submitRecommendationDecision(
  id: string,
  decision: Exclude<RecommendationDecisionStatus, "pending">,
): Promise<{ ok: boolean; isSynthetic: boolean }> {
  return withDemoFallback<{ ok: boolean; isSynthetic: boolean }>(
    async () => {
      await apiClient.post(
        DRAFT_UNIMPLEMENTED_ENDPOINTS.recommendationDecision(id),
        { decision },
      );
      return { ok: true, isSynthetic: false };
    },
    () => ({ ok: true, isSynthetic: true }),
    true,
  );
}

export async function queryInvestigationCopilot(
  payload: CopilotQueryPayload,
): Promise<CopilotQueryResponse> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.post<CopilotQueryResponse["reply"]>(
        DRAFT_UNIMPLEMENTED_ENDPOINTS.copilotQuery,
        payload,
      );
      return {
        reply: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => ({
      reply: {
        id: `COPILOT-DEMO-${Date.now()}`,
        role: "assistant",
        content:
          "Synthetic Demo Summary: Review flagged transaction signals and verify Person 3 customer intelligence status before taking action.",
        citedIds: payload.caseId ? [payload.caseId] : [],
        timestamp: new Date().toISOString(),
        isAdvisory: true,
      },
      isSynthetic: true,
    }),
    true,
  );
}
