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
  FraudNetworkClusterSummary,
  FraudNetworkGraph,
  FraudNetworkHubSummary,
  FraudNetworkNodeDetail,
  InvestigationCase,
  MuleChainSummary,
  MuleClusterIndicator,
  MuleFlowLink,
  NetworkEntityType,
  NetworkInvestigationSnapshot,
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
  caseFeedback: (id: string) => `/cases/${encodeURIComponent(id)}/feedback`,
  caseAttachments: (id: string) => `/cases/${encodeURIComponent(id)}/attachments`,
  caseReview: (id: string) => `/cases/${encodeURIComponent(id)}/review`,
  caseReport: (id: string) => `/cases/${encodeURIComponent(id)}/report`,
  caseAssignees: "/cases/assignees/list",
  copilotQuery: "/copilot/query",
  defaultNetwork: "/network",
  network: (customerId: string) => `/network/${encodeURIComponent(customerId)}`,
  networkHistory: (customerId: string) =>
    `/network/${encodeURIComponent(customerId)}/history`,
  networkExport: (customerId: string) =>
    `/network/${encodeURIComponent(customerId)}/export`,
  mules: "/mules",
  riskEngineConfig: "/risk-engine/config",
  riskRuleUpdate: (code: string) => `/risk-engine/rules/${encodeURIComponent(code)}`,
  riskThresholdsUpdate: "/risk-engine/thresholds",
  deviceClusters: "/devices/clusters/overview",
  transactions: "/transactions",
  behaviour: (customerId: string) => `/behaviour/${encodeURIComponent(customerId)}`,
  alerts: "/alerts",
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
  assignedToId?: string | null;
  title: string;
  summary: string;
  status: string;
  priority: string;
  dueAt?: string | null;
  escalatedAt?: string | null;
  escalationReason?: string | null;
  closureReason?: string | null;
  reviewStatus?: string | null;
  reviewNotes?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: { id: string; name: string } | null;
  evidenceAttachments?: Array<{
    id: string;
    title: string;
    entityType: "TRANSACTION" | "DEVICE" | "ALERT" | "NETWORK" | "DOCUMENT" | "NOTE";
    entityId: string;
    notes?: string | null;
    addedAt: string;
  }> | null;
  relatedCases?: Array<{
    id: string;
    caseNumber: string;
    title: string;
    status: string;
    priority: string;
  }>;
  statusHistory?: Array<{
    id: string;
    fromStatus?: string | null;
    toStatus: string;
    reason?: string | null;
    createdAt: string;
    actor?: { id: string; name: string; role: string } | null;
  }>;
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
  depth?: number;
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
    origin?: "STORED" | "DYNAMIC";
    detectedAt: string;
  }>;
  entityNodes?: Array<{
    id: string;
    entityType: NetworkEntityType;
    label: string;
    sublabel?: string;
    riskScore: number;
    riskLevel: string;
    customerId?: string;
    externalId?: string;
    isRoot?: boolean;
    isHub?: boolean;
    degree?: number;
  }>;
  entityEdges?: Array<{
    id: string;
    source: string;
    target: string;
    relationshipType: string;
    sharedAttribute: string;
    confidenceScore: number;
    origin?: "STORED" | "DYNAMIC";
    detectedAt: string;
  }>;
  clusters?: Array<
    Omit<FraudNetworkClusterSummary, "riskLevel"> & { riskLevel: string }
  >;
  hubs?: FraudNetworkHubSummary[];
  nodeDetails?: Record<string, FraudNetworkNodeDetail>;
  networkRisk?: {
    suspicionScore: number;
    riskLevel: string;
    independentSignalsCount: number;
    summary: string;
  };
  metadata?: {
    disclaimer?: string;
  };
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
    assignedToId: dto.assignedTo?.id ?? dto.assignedToId ?? null,
    status: mapBackendCaseStatus(dto.status),
    severity: mapRiskLevel(dto.priority),
    dueAt: dto.dueAt ?? null,
    escalatedAt: dto.escalatedAt ?? null,
    escalationReason: dto.escalationReason ?? null,
    closureReason: dto.closureReason ?? null,
    reviewStatus: dto.reviewStatus ?? null,
    reviewNotes: dto.reviewNotes ?? null,
    reviewedAt: dto.reviewedAt ?? null,
    reviewedByName: dto.reviewedBy?.name ?? null,
    evidenceAttachments: Array.isArray(dto.evidenceAttachments)
      ? dto.evidenceAttachments
      : [],
    relatedCases: dto.relatedCases ?? [],
    statusHistory: dto.statusHistory ?? [],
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
  reason?: string,
): Promise<{ ok: boolean; isSynthetic: boolean }> {
  return withDemoFallback<{ ok: boolean; isSynthetic: boolean }>(
    async () => {
      const backendId = await resolveBackendCaseId(caseId);
      const mapped = toBackendCaseStatus(status);
      await apiClient.patch(BACKEND_INVESTIGATION_ENDPOINTS.caseDetail(backendId), {
        status: mapped,
        ...(mapped === "ESCALATED" && reason ? { escalationReason: reason } : {}),
        ...(mapped.startsWith("CLOSED_") && reason ? { closureReason: reason } : {}),
      });
      return { ok: true, isSynthetic: false };
    },
    () => ({ ok: true, isSynthetic: true }),
  );
}

export async function fetchCaseAssignees(): Promise<
  Array<{ id: string; name: string; email: string; role: string }>
> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<{
        assignees: Array<{ id: string; name: string; email: string; role: string }>;
      }>(BACKEND_INVESTIGATION_ENDPOINTS.caseAssignees);
      return response.data.assignees;
    },
    () => [],
  );
}

export async function updateInvestigationCaseDetails(
  caseId: string,
  patch: {
    priority?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    assignedToId?: string | null;
    dueAt?: string | null;
    escalationReason?: string;
    closureReason?: string;
    relatedCaseIds?: string[];
  },
): Promise<{ ok: boolean; isSynthetic: boolean }> {
  return withDemoFallback<{ ok: boolean; isSynthetic: boolean }>(
    async () => {
      const backendId = await resolveBackendCaseId(caseId);
      await apiClient.patch(
        BACKEND_INVESTIGATION_ENDPOINTS.caseDetail(backendId),
        patch,
      );
      return { ok: true, isSynthetic: false };
    },
    () => ({ ok: true, isSynthetic: true }),
  );
}

export async function attachCaseEvidence(
  caseId: string,
  payload: {
    title: string;
    entityType: "TRANSACTION" | "DEVICE" | "ALERT" | "NETWORK" | "DOCUMENT" | "NOTE";
    entityId: string;
    notes?: string;
  },
): Promise<{ ok: boolean }> {
  const backendId = await resolveBackendCaseId(caseId);
  await apiClient.post(
    BACKEND_INVESTIGATION_ENDPOINTS.caseAttachments(backendId),
    payload,
  );
  return { ok: true };
}

export async function submitSupervisorReview(
  caseId: string,
  payload: {
    reviewStatus: "APPROVED" | "CHANGES_REQUESTED";
    reviewNotes: string;
  },
): Promise<{ ok: boolean }> {
  const backendId = await resolveBackendCaseId(caseId);
  await apiClient.post(
    BACKEND_INVESTIGATION_ENDPOINTS.caseReview(backendId),
    payload,
  );
  return { ok: true };
}

export async function exportCaseReport(
  caseId: string,
): Promise<{ filename: string; content: string; mimeType: string }> {
  const backendId = await resolveBackendCaseId(caseId);
  const response = await apiClient.get<{
    filename: string;
    content: string;
    mimeType: string;
  }>(BACKEND_INVESTIGATION_ENDPOINTS.caseReport(backendId));
  return response.data;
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

function classifyRelationshipStrength(
  confidence: number,
): "strong" | "moderate" | "weak" {
  if (confidence >= 0.8) return "strong";
  if (confidence >= 0.55) return "moderate";
  return "weak";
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
          strength: classifyRelationshipStrength(edge.confidenceScore),
          riskLevel: mapRiskLevel(targetNode?.riskLevel ?? "MEDIUM"),
          detectedAt: edge.detectedAt,
          isSynthetic: false,
        };
      });
      return { links, isSynthetic: false };
    },
    () => ({
      links: SYNTHETIC_CROSS_ACCOUNT_LINKS.map((link) => ({
        ...link,
        strength: link.strength ?? classifyRelationshipStrength(link.confidence),
      })),
      isSynthetic: true,
    }),
  );
}

export async function fetchFraudNetwork(
  customerId?: string,
  options?: { depth?: number; expand?: string[] },
): Promise<FraudNetworkGraph> {
  return withDemoFallback<FraudNetworkGraph>(
    async () => {
      const endpoint = customerId
        ? BACKEND_INVESTIGATION_ENDPOINTS.network(customerId)
        : BACKEND_INVESTIGATION_ENDPOINTS.defaultNetwork;
      const response = await apiClient.get<BackendNetworkResponseDto>(endpoint, {
        params: {
          depth: options?.depth ?? 2,
          expand: options?.expand?.length ? options.expand.join(",") : undefined,
        },
      });
      const d = response.data;
      return {
        rootCustomerId: d.rootCustomerId,
        depth: d.depth ?? 2,
        nodes: d.nodes.map((n) => ({
          id: n.id,
          label: `${n.label} (${n.externalId})`,
          entityType: "account",
          riskLevel: mapRiskLevel(n.riskLevel),
          riskScore: Math.round(n.riskScore),
          customerId: n.id,
          externalId: n.externalId,
          isRoot: n.isRoot,
        })),
        edges: d.edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          relationship: e.relationshipType,
          sharedAttribute: e.sharedAttribute,
          weight: e.confidenceScore,
          flagged: e.confidenceScore >= 0.7,
          detectedAt: e.detectedAt,
          origin: e.origin,
        })),
        entityNodes: d.entityNodes?.map((en) => ({
          id: en.id,
          label: en.label,
          sublabel: en.sublabel,
          entityType: en.entityType,
          riskLevel: mapRiskLevel(en.riskLevel),
          riskScore: Math.round(en.riskScore),
          customerId: en.customerId,
          externalId: en.externalId,
          isRoot: en.isRoot,
          isHub: en.isHub,
          degree: en.degree,
        })),
        entityEdges: d.entityEdges?.map((ee) => ({
          id: ee.id,
          source: ee.source,
          target: ee.target,
          relationship: ee.relationshipType,
          sharedAttribute: ee.sharedAttribute,
          weight: ee.confidenceScore,
          flagged: ee.confidenceScore >= 0.7,
          detectedAt: ee.detectedAt,
          origin: ee.origin,
        })),
        clusters: d.clusters?.map((cl) => ({
          ...cl,
          riskLevel: mapRiskLevel(cl.riskLevel),
        })),
        hubs: d.hubs,
        nodeDetails: d.nodeDetails,
        networkRisk: d.networkRisk
          ? {
              ...d.networkRisk,
              riskLevel: mapRiskLevel(d.networkRisk.riskLevel),
            }
          : undefined,
        disclaimer: d.metadata?.disclaimer,
        isSynthetic: false,
      };
    },
    () => SYNTHETIC_FRAUD_NETWORK,
  );
}

export async function fetchNetworkHistory(
  customerId: string,
): Promise<NetworkInvestigationSnapshot[]> {
  return withDemoFallback<NetworkInvestigationSnapshot[]>(
    async () => {
      const response = await apiClient.get<{
        items: NetworkInvestigationSnapshot[];
      }>(BACKEND_INVESTIGATION_ENDPOINTS.networkHistory(customerId));
      return response.data.items;
    },
    () => [],
  );
}

export async function saveNetworkSnapshot(
  customerId: string,
  payload?: { title?: string; summary?: string },
): Promise<NetworkInvestigationSnapshot> {
  const response = await apiClient.post<{
    snapshot: NetworkInvestigationSnapshot;
  }>(BACKEND_INVESTIGATION_ENDPOINTS.networkHistory(customerId), payload ?? {});
  return response.data.snapshot;
}

export async function exportNetworkReport(
  customerId: string,
  format: "json" | "csv",
): Promise<{ filename: string; content: string; mimeType: string }> {
  const response = await apiClient.get<{
    filename: string;
    content: string;
    mimeType: string;
  }>(BACKEND_INVESTIGATION_ENDPOINTS.networkExport(customerId), {
    params: { format },
  });
  return response.data;
}

export async function fetchMuleClusters(customerId?: string): Promise<{
  clusters: MuleClusterIndicator[];
  disclaimer?: string;
  analyzedTransactions?: number;
  isSynthetic: boolean;
}> {
  return withDemoFallback<{
    clusters: MuleClusterIndicator[];
    disclaimer?: string;
    analyzedTransactions?: number;
    isSynthetic: boolean;
  }>(
    async () => {
      const response = await apiClient.get<{
        clusters: Array<{
          clusterId: string;
          label: string;
          primaryCustomerId: string;
          accountIds: string[];
          customerNames: Array<{ id: string; externalId: string; fullName: string }>;
          intermediaryAccounts: Array<{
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
          suspicionScore: number;
          riskLevel: string;
          signals: Array<{
            code: string;
            label: string;
            severity: string;
            description: string;
            weight: number;
          }>;
          chains: MuleChainSummary[];
          flows: MuleFlowLink[];
        }>;
        disclaimer: string;
        analyzedTransactions: number;
      }>(BACKEND_INVESTIGATION_ENDPOINTS.mules, {
        params: { customerId: customerId || undefined },
      });

      const clusters: MuleClusterIndicator[] = response.data.clusters.map((c) => ({
        clusterId: c.clusterId,
        label: c.label,
        primaryCustomerId: c.primaryCustomerId,
        accountIds: c.accountIds,
        customerNames: c.customerNames,
        intermediaryAccounts: c.intermediaryAccounts,
        fanInCount: c.fanInCount,
        fanOutCount: c.fanOutCount,
        passThroughRatio: c.passThroughRatio,
        avgHoldMinutes: c.avgHoldMinutes,
        riskScore: Math.round(c.suspicionScore),
        riskLevel: mapRiskLevel(c.riskLevel),
        indicators: c.signals.map((s) => ({
          id: `${c.clusterId}-${s.code}`,
          label: s.label,
          category: "network",
          severity: mapRiskLevel(s.severity),
          description: s.description,
          weight: s.weight,
        })),
        chains: c.chains,
        flows: c.flows,
        isSynthetic: false,
      }));

      return {
        clusters,
        disclaimer: response.data.disclaimer,
        analyzedTransactions: response.data.analyzedTransactions,
        isSynthetic: false,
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
  customerOrIncidentId: string,
): Promise<AttackReplayTimeline> {
  return withDemoFallback<AttackReplayTimeline>(
    async () => {
      const [txRes, behRes, alertRes] = await Promise.all([
        apiClient
          .get<{
            items: Array<{
              id: string;
              amount: number;
              currency: string;
              channel: string;
              status: string;
              riskScore: number | null;
              timestamp: string;
            }>;
          }>(BACKEND_INVESTIGATION_ENDPOINTS.transactions, {
            params: { customerId: customerOrIncidentId, limit: 20 },
          })
          .catch(() => ({ data: { items: [] } })),
        apiClient
          .get<{
            events: Array<{
              id: string;
              eventType: string;
              actionCategory: string;
              timestamp: string;
            }>;
          }>(BACKEND_INVESTIGATION_ENDPOINTS.behaviour(customerOrIncidentId), {
            params: { limit: 15 },
          })
          .catch(() => ({ data: { events: [] } })),
        apiClient
          .get<{
            items: Array<{
              id: string;
              title: string;
              severity: string;
              createdAt: string;
            }>;
          }>(BACKEND_INVESTIGATION_ENDPOINTS.alerts, {
            params: { customerId: customerOrIncidentId, limit: 10 },
          })
          .catch(() => ({ data: { items: [] } })),
      ]);

      const rawEvents: Array<{
        id: string;
        timestamp: string;
        eventType: string;
        actorId: string;
        description: string;
        riskDelta: number;
        evidenceSource: string;
        metadata: Record<string, string | number>;
      }> = [];

      for (const b of behRes.data.events) {
        rawEvents.push({
          id: b.id,
          timestamp: b.timestamp,
          eventType: b.eventType,
          actorId: customerOrIncidentId,
          description: `Behavioural event: ${b.actionCategory}`,
          riskDelta: 10,
          evidenceSource: "Person 3 Behavioural Telemetry",
          metadata: { category: b.actionCategory },
        });
      }

      for (const tx of txRes.data.items) {
        const delta = Math.round((tx.riskScore ?? 20) * 0.4);
        rawEvents.push({
          id: tx.id,
          timestamp: tx.timestamp,
          eventType: `TX_${tx.status}`,
          actorId: tx.id,
          description: `${tx.channel} ${tx.currency} ${tx.amount.toLocaleString()} (${tx.status})`,
          riskDelta: delta,
          evidenceSource: "Transaction Engine",
          metadata: { amount: tx.amount, status: tx.status },
        });
      }

      for (const a of alertRes.data.items) {
        rawEvents.push({
          id: a.id,
          timestamp: a.createdAt,
          eventType: `ALERT_${a.severity}`,
          actorId: a.id,
          description: a.title,
          riskDelta: 15,
          evidenceSource: "Fraud Alert Engine",
          metadata: { severity: a.severity },
        });
      }

      rawEvents.sort(
        (a, b) =>
          new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
      );

      let cumulative = 0;
      const events = rawEvents.map((ev, idx) => {
        cumulative = Math.min(100, cumulative + ev.riskDelta);
        return {
          ...ev,
          incidentId: customerOrIncidentId,
          stepOrder: idx + 1,
          cumulativeRiskScore: cumulative,
        };
      });

      return {
        incidentId: customerOrIncidentId,
        title: `Reconstructed Timeline for ${customerOrIncidentId}`,
        events,
        isSynthetic: false,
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
  return withDemoFallback<{
    items: VerificationRecommendation[];
    isSynthetic: boolean;
  }>(
    async () => {
      const casesRes = await apiClient.get<{ items: BackendCaseDto[] }>(
        BACKEND_INVESTIGATION_ENDPOINTS.cases,
        { params: { limit: 25 } },
      );

      const recommendations: VerificationRecommendation[] = [];
      for (const c of casesRes.data.items) {
        const p3 = await getCustomerIntelligenceSignalSummary(c.customerId).catch(
          () => null,
        );
        const livenessNeeded =
          p3?.livenessCheckStatus &&
          p3.livenessCheckStatus !== "passed_heuristic";
        const untrustedDevice =
          p3?.deviceTrustLevel === "anomalous" ||
          p3?.deviceTrustLevel === "unknown";

        const recommendedAction: VerificationRecommendation["recommendedAction"] =
          livenessNeeded
            ? "step_up_liveness"
            : untrustedDevice
              ? "document_recheck"
              : "manual_review";

        recommendations.push({
          id: `REC-${c.caseNumber}`,
          targetAccountId: c.customer?.externalId ?? c.customerId,
          customerId: c.customerId,
          caseId: c.id,
          confidence: p3 ? 0.86 : 0.72,
          recommendedAction,
          rationale:
            p3?.explainableIndicators[0]?.description ??
            `Case ${c.caseNumber}: ${c.summary}`,
          priority: mapRiskLevel(c.priority),
          indicators: p3?.explainableIndicators ?? [],
          status:
            c.feedback && c.feedback.length > 0
              ? c.feedback[0].isTruePositive
                ? "accepted"
                : "dismissed"
              : "pending",
          createdAt: c.createdAt,
          isSynthetic: false,
        });
      }

      return { items: recommendations, isSynthetic: false };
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
  caseId?: string,
): Promise<{ ok: boolean; isSynthetic: boolean }> {
  return withDemoFallback<{ ok: boolean; isSynthetic: boolean }>(
    async () => {
      if (caseId) {
        const backendCaseId = await resolveBackendCaseId(caseId);
        await apiClient.post(
          BACKEND_INVESTIGATION_ENDPOINTS.caseFeedback(backendCaseId),
          {
            isTruePositive: decision === "accepted",
            reason: `Investigator ${decision} verification recommendation ${id}.`,
          },
        );
        return { ok: true, isSynthetic: false };
      }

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
  return withDemoFallback<CopilotQueryResponse>(
    async () => {
      const response = await apiClient.post<{
        mode: "DETERMINISTIC_GROUNDED_ASSISTANT";
        engineLabel: string;
        content: string;
        facts: string[];
        inferences: string[];
        recommendations: string[];
        missingEvidence: string[];
        citedIds: string[];
        isAdvisory: true;
        generatedAt: string;
      }>(BACKEND_INVESTIGATION_ENDPOINTS.copilotQuery, {
        prompt: payload.prompt,
        caseId: payload.caseId || undefined,
        customerId: payload.customerId || undefined,
      });

      const d = response.data;
      return {
        reply: {
          id: `COPILOT-DB-${Date.now()}`,
          role: "assistant",
          mode: d.mode,
          engineLabel: d.engineLabel,
          content: d.content,
          facts: d.facts,
          inferences: d.inferences,
          recommendations: d.recommendations,
          missingEvidence: d.missingEvidence,
          citedIds: d.citedIds,
          timestamp: d.generatedAt,
          isAdvisory: true,
        },
        isSynthetic: false,
      };
    },
    () => {
      const snap = payload.contextSnapshot;
      const facts: string[] = [];
      if (snap?.caseSummary) facts.push(`Case summary: ${snap.caseSummary}`);
      if (snap?.transactionIds?.length) {
        facts.push(`Observed transactions: ${snap.transactionIds.join(", ")}`);
      }
      if (snap?.linkedAccounts?.length) {
        facts.push(`Linked accounts: ${snap.linkedAccounts.join(", ")}`);
      }
      if (snap?.indicators?.length) {
        facts.push(`Triggered indicators: ${snap.indicators.join("; ")}`);
      }
      if (facts.length === 0) {
        facts.push("No active case or transaction records were attached to this query.");
      }

      const inferences = [
        "Available indicators suggest elevated review priority, but shared attributes or velocity alone do not prove fraud.",
      ];
      const recommendations = [
        "Verify Person 3 liveness/device trust status before releasing or escalating any held item.",
        "Confirm counterparty relationship and record an investigator note with supporting evidence.",
      ];

      return {
        reply: {
          id: `COPILOT-LOCAL-${Date.now()}`,
          role: "assistant",
          mode: "local_evidence_synthesis",
          engineLabel: "Offline Fallback Evidence Synthesis (Backend unreachable)",
          content: `Offline Local Evidence Synthesis for "${payload.prompt}".`,
          facts,
          inferences,
          recommendations,
          missingEvidence: ["Backend database unreachable — operating in synthetic fallback mode."],
          citedIds: [
            ...(payload.caseId ? [payload.caseId] : []),
            ...(snap?.transactionIds ?? []),
          ],
          timestamp: new Date().toISOString(),
          isAdvisory: true,
        },
        isSynthetic: true,
      };
    },
    true,
  );
}
