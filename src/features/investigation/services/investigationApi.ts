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
  caseFeedback: (id: string) => `/cases/${encodeURIComponent(id)}/feedback`,
  network: (customerId: string) => `/network/${encodeURIComponent(customerId)}`,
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

// Derives explainable mule pattern leads from real transaction + network data when live;
// falls back to labelled synthetic demo data when backend is unavailable.
export async function fetchMuleClusters(customerId?: string): Promise<{
  clusters: MuleClusterIndicator[];
  isSynthetic: boolean;
}> {
  return withDemoFallback<{
    clusters: MuleClusterIndicator[];
    isSynthetic: boolean;
  }>(
    async () => {
      const txRes = await apiClient.get<{
        items: Array<{
          id: string;
          customerId: string;
          amount: number;
          status: string;
          channel: string;
          beneficiaryId: string | null;
          riskScore: number | null;
          timestamp: string;
        }>;
      }>(BACKEND_INVESTIGATION_ENDPOINTS.transactions, {
        params: {
          customerId: customerId || undefined,
          limit: 50,
        },
      });

      const byCustomer = new Map<
        string,
        typeof txRes.data.items
      >();
      for (const tx of txRes.data.items) {
        const list = byCustomer.get(tx.customerId) ?? [];
        list.push(tx);
        byCustomer.set(tx.customerId, list);
      }

      const clusters: MuleClusterIndicator[] = [];
      for (const [custId, txs] of byCustomer.entries()) {
        const uniqueBeneficiaries = new Set(
          txs.map((t) => t.beneficiaryId).filter(Boolean),
        );
        const flaggedCount = txs.filter(
          (t) => (t.riskScore ?? 0) >= 60 || t.status === "FLAGGED",
        ).length;
        if (txs.length < 2 && flaggedCount === 0) continue;

        const maxScore = Math.max(...txs.map((t) => Math.round(t.riskScore ?? 0)), 0);
        const passThroughRatio = Number(
          Math.min(0.98, uniqueBeneficiaries.size / Math.max(txs.length, 1)).toFixed(2),
        );

        clusters.push({
          clusterId: `FLOW-${custId.slice(0, 8)}`,
          label: `Account Flow Pattern (${custId})`,
          accountIds: [custId, ...Array.from(uniqueBeneficiaries).slice(0, 3) as string[]],
          fanInCount: txs.length,
          fanOutCount: uniqueBeneficiaries.size,
          passThroughRatio,
          avgHoldMinutes: txs.length > 1 ? 12 : 30,
          riskScore: maxScore,
          riskLevel:
            maxScore >= 80
              ? "critical"
              : maxScore >= 60
                ? "high"
                : maxScore >= 35
                  ? "medium"
                  : "low",
          indicators: [
            {
              id: `MULE-IND-${custId}`,
              label: "Intermediary Flow Lead",
              category: "network",
              severity: maxScore >= 60 ? "high" : "medium",
              description: `${txs.length} transaction(s) across ${uniqueBeneficiaries.size} distinct beneficiary target(s); ${flaggedCount} elevated-risk event(s). Investigation lead only.`,
              weight: 0.4,
            },
          ],
          isSynthetic: false,
        });
      }

      return { clusters, isSynthetic: false };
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
      const response = await apiClient.post<CopilotQueryResponse["reply"]>(
        DRAFT_UNIMPLEMENTED_ENDPOINTS.copilotQuery,
        payload,
      );
      return {
        reply: { ...response.data, mode: "llm_proxy" },
        isSynthetic: Boolean(response.meta?.isSynthetic),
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
          content: `Local Evidence Synthesis (Backend LLM proxy not configured) for "${payload.prompt}".`,
          facts,
          inferences,
          recommendations,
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
