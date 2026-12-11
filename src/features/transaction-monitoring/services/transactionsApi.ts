import { env, hasConfiguredBackend } from "@/config/env";
import {
  apiClient,
  getAuthToken,
  isBackendUnavailableError,
} from "@/services/api/client";
import { mapRiskLevel } from "@/services/api/riskpulse";
import { getRealtimeAlertStatus } from "@/services/notifications/realtime";
import type { RiskIndicator } from "@/types/risk";
import { SYNTHETIC_MONITORED_TRANSACTIONS } from "../demo/transactionsDemo";
import type {
  MonitoredTransaction,
  TransactionChannel,
  TransactionFeedResult,
  TransactionFilterParams,
  TransactionStatus,
} from "../types";

export const BACKEND_TRANSACTION_ENDPOINTS = {
  list: "/transactions",
  detail: (id: string) => `/transactions/${encodeURIComponent(id)}`,
} as const;

export const TRANSACTION_SOCKET_EVENTS = {
  created: "alert:created",
  updated: "alert:updated",
} as const;

interface BackendTransactionDto {
  id: string;
  customerId: string;
  beneficiaryId: string | null;
  deviceId: string | null;
  amount: number;
  currency: string;
  channel: string;
  status: string;
  ipAddress: string | null;
  location: string | null;
  country: string | null;
  riskScore: number | null;
  riskLevel: string | null;
  timestamp: string;
  customer?: {
    id: string;
    externalId: string;
    fullName: string;
    profile?: {
      averageTransactionAmount: number;
      expectedMonthlyVolume: number;
      preferredCurrency: string;
    } | null;
  };
  beneficiary?: {
    name: string;
    accountNumber: string;
  } | null;
  riskAssessment?: {
    riskScore: number;
    riskLevel: string;
    modelVersion?: string | null;
    evaluationDurationMs?: number | null;
    triggeredSignals?: Array<{
      code: string;
      ruleTriggered?: string;
      category: string;
      points?: number;
      description: string;
      recommendedAction?: string;
      timestamp?: string;
      evidence?: Record<string, unknown>;
    }>;
    explanations?: string[];
  } | null;
  fraudAlerts?: Array<{ id: string }>;
}

function mapTransactionStatus(status: string): TransactionStatus {
  const upper = status.toUpperCase();
  if (upper === "BLOCKED" || upper === "FLAGGED") return "held";
  if (upper === "FAILED") return "failed";
  if (upper === "COMPLETED") return "completed";
  return "pending";
}

function toBackendTransactionStatus(
  status?: TransactionStatus | "all",
): string | undefined {
  if (!status || status === "all") return undefined;
  if (status === "held") return "FLAGGED";
  if (status === "failed") return "FAILED";
  if (status === "completed") return "COMPLETED";
  return "PENDING";
}

function mapTransactionChannel(channel: string): TransactionChannel {
  const upper = channel.toUpperCase();
  if (upper === "UPI") return "upi_instant";
  if (upper === "WIRE") return "wire";
  if (upper === "CARD") return "card";
  if (upper === "WALLET") return "wallet";
  return "bank_transfer";
}

function mapSignalCategory(category: string): RiskIndicator["category"] {
  const upper = category.toUpperCase();
  if (upper === "DEVICE") return "device";
  if (upper === "IP_NETWORK") return "network";
  if (upper === "BEHAVIOUR" || upper === "PROFILE_CHANGE") return "behavioural";
  if (upper === "LOCATION") return "identity";
  return "transaction";
}

function mapBackendTransaction(dto: BackendTransactionDto): MonitoredTransaction {
  const riskLevel = mapRiskLevel(
    dto.riskAssessment?.riskLevel ?? dto.riskLevel ?? "LOW",
  );
  const riskScore = Math.round(
    dto.riskAssessment?.riskScore ?? dto.riskScore ?? 0,
  );

  const indicators: RiskIndicator[] = Array.isArray(
    dto.riskAssessment?.triggeredSignals,
  )
    ? dto.riskAssessment.triggeredSignals.map((sig, idx) => ({
        id: `${dto.id}-sig-${idx}`,
        label: sig.code.replace(/_/g, " "),
        category: mapSignalCategory(sig.category),
        severity: riskLevel,
        description: sig.description,
        weight: sig.points,
        ruleTriggered: sig.ruleTriggered ?? `Rule: ${sig.code.replace(/_/g, " ")}`,
        recommendedAction: sig.recommendedAction,
        timestamp: sig.timestamp ?? dto.timestamp,
        evidence: sig.evidence,
      }))
    : [];

  const explanationSummary =
    (Array.isArray(dto.riskAssessment?.explanations) &&
      dto.riskAssessment.explanations[0]) ||
    `${dto.channel} transaction of ${dto.currency} ${dto.amount.toLocaleString()} (${dto.status}).`;

  return {
    id: dto.id,
    accountId: dto.customer?.externalId ?? dto.customerId,
    customerId: dto.customerId,
    customerName: dto.customer?.fullName ?? dto.customerId,
    amount: dto.amount,
    currency: dto.currency,
    status: mapTransactionStatus(dto.status),
    channel: mapTransactionChannel(dto.channel),
    counterparty: dto.beneficiary
      ? `${dto.beneficiary.name} (${dto.beneficiary.accountNumber})`
      : dto.channel,
    location:
      dto.location && dto.country
        ? `${dto.location}, ${dto.country}`
        : (dto.location ?? dto.country ?? undefined),
    deviceId: dto.deviceId ?? undefined,
    riskScore,
    riskLevel,
    indicators,
    explanationSummary,
    baselineAverageAmount:
      dto.customer?.profile?.averageTransactionAmount || undefined,
    recommendedAction:
      indicators.find((i) => i.recommendedAction)?.recommendedAction ??
      (riskScore >= 60
        ? "Hold for investigator review and correlate against customer telemetry & linked network entities."
        : "No manual intervention required unless external alerts arise."),
    modelVersion: dto.riskAssessment?.modelVersion ?? undefined,
    evaluationDurationMs:
      dto.riskAssessment?.evaluationDurationMs ?? undefined,
    timestamp: dto.timestamp,
    isSynthetic: false,
  };
}

async function withDemoFallback<T>(
  remoteCall: () => Promise<T>,
  demoFactory: () => T,
): Promise<T> {
  if (!hasConfiguredBackend() || !getAuthToken()) {
    if (env.enableDemoData && !hasConfiguredBackend()) {
      return demoFactory();
    }
    if (!hasConfiguredBackend()) {
      throw new Error("Backend API is not configured and demo data is disabled.");
    }
  }

  try {
    return await remoteCall();
  } catch (error) {
    if (isBackendUnavailableError(error) && env.enableDemoData) {
      return demoFactory();
    }
    throw error;
  }
}

function filterTransactionsClientSide(
  items: MonitoredTransaction[],
  filters?: TransactionFilterParams,
): MonitoredTransaction[] {
  if (!filters) return items;

  const query = filters.search?.trim().toLowerCase() ?? "";

  return items.filter((tx) => {
    if (filters.status && filters.status !== "all" && tx.status !== filters.status) {
      return false;
    }
    if (
      filters.riskLevel &&
      filters.riskLevel !== "all" &&
      tx.riskLevel !== filters.riskLevel
    ) {
      return false;
    }
    if (
      filters.channel &&
      filters.channel !== "all" &&
      tx.channel !== filters.channel
    ) {
      return false;
    }
    if (
      filters.customerId &&
      tx.customerId.toLowerCase() !== filters.customerId.toLowerCase() &&
      tx.accountId.toLowerCase() !== filters.customerId.toLowerCase()
    ) {
      return false;
    }
    if (query) {
      const haystack = `${tx.id} ${tx.customerName} ${tx.customerId} ${tx.accountId} ${tx.counterparty} ${tx.explanationSummary}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export async function fetchMonitoredTransactions(
  filters?: TransactionFilterParams,
): Promise<TransactionFeedResult> {
  return withDemoFallback<TransactionFeedResult>(
    async () => {
      const response = await apiClient.get<{
        items: BackendTransactionDto[];
        pagination?: { total?: number };
      }>(BACKEND_TRANSACTION_ENDPOINTS.list, {
        params: {
          status: toBackendTransactionStatus(filters?.status),
          riskLevel:
            filters?.riskLevel && filters.riskLevel !== "all"
              ? filters.riskLevel.toUpperCase()
              : undefined,
          customerId: filters?.customerId,
          page: filters?.page ?? 1,
          limit: filters?.pageSize ?? 50,
        },
      });

      const mapped = response.data.items.map(mapBackendTransaction);
      const filtered = filterTransactionsClientSide(mapped, {
        ...filters,
        status: "all", // already filtered or preserved for 'held' -> BLOCKED+FLAGGED
      });
      // Re-apply status='held' client-side cleanly since held covers both BLOCKED and FLAGGED
      const finalItems =
        filters?.status === "held"
          ? filtered.filter((t) => t.status === "held")
          : filtered;

      return {
        items: finalItems,
        total: finalItems.length,
        isSynthetic: false,
      };
    },
    () => {
      const filtered = filterTransactionsClientSide(
        SYNTHETIC_MONITORED_TRANSACTIONS,
        filters,
      );
      return {
        items: filtered,
        total: filtered.length,
        isSynthetic: true,
      };
    },
  );
}

export async function fetchTransactionById(transactionId: string): Promise<{
  transaction: MonitoredTransaction | null;
  isSynthetic: boolean;
}> {
  return withDemoFallback<{
    transaction: MonitoredTransaction | null;
    isSynthetic: boolean;
  }>(
    async () => {
      const response = await apiClient.get<{
        transaction: BackendTransactionDto;
      }>(BACKEND_TRANSACTION_ENDPOINTS.detail(transactionId));
      return {
        transaction: mapBackendTransaction(response.data.transaction),
        isSynthetic: false,
      };
    },
    () => ({
      transaction:
        SYNTHETIC_MONITORED_TRANSACTIONS.find(
          (tx) => tx.id.toLowerCase() === transactionId.toLowerCase(),
        ) ?? null,
      isSynthetic: true,
    }),
  );
}

export function getTransactionStreamStatus() {
  return getRealtimeAlertStatus();
}
