import { env, hasConfiguredBackend } from "@/config/env";
import { apiClient } from "@/services/api/client";
import {
  SYNTHETIC_ATTACK_REPLAY,
  SYNTHETIC_CROSS_ACCOUNT_LINKS,
  SYNTHETIC_FRAUD_NETWORK,
  SYNTHETIC_INVESTIGATION_CASES,
  SYNTHETIC_MULE_CLUSTERS,
  SYNTHETIC_VERIFICATION_RECOMMENDATIONS,
} from "../demo/investigationDemo";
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
  VerificationRecommendation,
} from "../types";

/**
 * DRAFT API CONTRACTS (Pending Person 2 confirmation)
 * Expected prefix per INTEGRATION_GUIDE.md: /api/v1/fraud-intelligence
 */
export const DRAFT_INVESTIGATION_ENDPOINTS = {
  cases: "/fraud-intelligence/cases",
  caseDetail: (caseId: string) =>
    `/fraud-intelligence/cases/${encodeURIComponent(caseId)}`,
  caseNotes: (caseId: string) =>
    `/fraud-intelligence/cases/${encodeURIComponent(caseId)}/notes`,
  linkage: (accountId: string) =>
    `/fraud-intelligence/linkage/${encodeURIComponent(accountId)}`,
  network: "/fraud-intelligence/network",
  mules: "/fraud-intelligence/mules",
  replay: (incidentId: string) =>
    `/fraud-intelligence/replay/${encodeURIComponent(incidentId)}`,
  recommendations: "/fraud-intelligence/recommendations",
  recommendationDecision: (id: string) =>
    `/fraud-intelligence/recommendations/${encodeURIComponent(id)}/decision`,
  copilotQuery: "/fraud-intelligence/copilot/query",
} as const;

/**
 * DRAFT SOCKET.IO EVENTS (Pending Person 2 confirmation)
 */
export const DRAFT_INVESTIGATION_SOCKET_EVENTS = {
  alertCreated: "fraud:alert:created",
  caseUpdated: "fraud:case:updated",
} as const;

async function withDemoFallback<T>(
  remoteCall: () => Promise<T>,
  demoFactory: () => T,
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
    if (env.enableDemoData) {
      return demoFactory();
    }
    throw error;
  }
}

export async function fetchInvestigationCases(): Promise<{
  items: InvestigationCase[];
  isSynthetic: boolean;
}> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<InvestigationCase[]>(
        DRAFT_INVESTIGATION_ENDPOINTS.cases,
      );
      return {
        items: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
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
      const response = await apiClient.get<InvestigationCase>(
        DRAFT_INVESTIGATION_ENDPOINTS.caseDetail(caseId),
      );
      return {
        item: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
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
      await apiClient.patch(DRAFT_INVESTIGATION_ENDPOINTS.caseDetail(caseId), {
        status,
      });
      return { ok: true, isSynthetic: false };
    },
    () => ({ ok: true, isSynthetic: true }),
  );
}

/**
 * Records an investigator note on a case (Draft API contract).
 * In synthetic demo mode, returns a local demo note clearly marked as non-persisted.
 */
export async function addInvestigationCaseNote(
  caseId: string,
  content: string,
  author: string,
): Promise<{ note: CaseNote; isSynthetic: boolean }> {
  return withDemoFallback<{ note: CaseNote; isSynthetic: boolean }>(
    async () => {
      const response = await apiClient.post<CaseNote>(
        DRAFT_INVESTIGATION_ENDPOINTS.caseNotes(caseId),
        { content, author },
      );
      return {
        note: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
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

export async function fetchCrossAccountLinkage(accountId: string): Promise<{
  links: CrossAccountLink[];
  isSynthetic: boolean;
}> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<CrossAccountLink[]>(
        DRAFT_INVESTIGATION_ENDPOINTS.linkage(accountId),
      );
      return {
        links: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => ({
      links: SYNTHETIC_CROSS_ACCOUNT_LINKS,
      isSynthetic: true,
    }),
  );
}

export async function fetchFraudNetwork(): Promise<FraudNetworkGraph> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<FraudNetworkGraph>(
        DRAFT_INVESTIGATION_ENDPOINTS.network,
      );
      return {
        ...response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => SYNTHETIC_FRAUD_NETWORK,
  );
}

export async function fetchMuleClusters(): Promise<{
  clusters: MuleClusterIndicator[];
  isSynthetic: boolean;
}> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<MuleClusterIndicator[]>(
        DRAFT_INVESTIGATION_ENDPOINTS.mules,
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
  );
}

export async function fetchAttackReplay(
  incidentId: string,
): Promise<AttackReplayTimeline> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<AttackReplayTimeline>(
        DRAFT_INVESTIGATION_ENDPOINTS.replay(incidentId),
      );
      return {
        ...response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => SYNTHETIC_ATTACK_REPLAY,
  );
}

export async function fetchVerificationRecommendations(): Promise<{
  items: VerificationRecommendation[];
  isSynthetic: boolean;
}> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<VerificationRecommendation[]>(
        DRAFT_INVESTIGATION_ENDPOINTS.recommendations,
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
  );
}

export async function submitRecommendationDecision(
  id: string,
  decision: Exclude<RecommendationDecisionStatus, "pending">,
): Promise<{ ok: boolean; isSynthetic: boolean }> {
  return withDemoFallback<{ ok: boolean; isSynthetic: boolean }>(
    async () => {
      await apiClient.post(
        DRAFT_INVESTIGATION_ENDPOINTS.recommendationDecision(id),
        { decision },
      );
      return { ok: true, isSynthetic: false };
    },
    () => ({ ok: true, isSynthetic: true }),
  );
}

/**
 * Proxies investigator prompts to Person 2's backend LLM endpoint.
 * Never embeds LLM API keys in frontend code.
 */
export async function queryInvestigationCopilot(
  payload: CopilotQueryPayload,
): Promise<CopilotQueryResponse> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.post<CopilotQueryResponse["reply"]>(
        DRAFT_INVESTIGATION_ENDPOINTS.copilotQuery,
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
          "Synthetic Demo Summary: Review TXN-90421 (new device + 6.4x wire median) and verify Person 3 liveness status before any account action.",
        citedIds: payload.caseId ? [payload.caseId, "TXN-90421"] : ["TXN-90421"],
        timestamp: new Date().toISOString(),
        isAdvisory: true,
      },
      isSynthetic: true,
    }),
  );
}
