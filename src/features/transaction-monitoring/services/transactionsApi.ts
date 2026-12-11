import { env, hasConfiguredBackend } from "@/config/env";
import { apiClient } from "@/services/api/client";
import { getRealtimeAlertStatus } from "@/services/notifications/realtime";
import { SYNTHETIC_MONITORED_TRANSACTIONS } from "../demo/transactionsDemo";
import type {
  MonitoredTransaction,
  TransactionFeedResult,
  TransactionFilterParams,
} from "../types";

/**
 * DRAFT API CONTRACT (Pending Person 2 confirmation)
 * Expected prefix per INTEGRATION_GUIDE.md: /api/v1/fraud-intelligence
 */
export const DRAFT_TRANSACTION_ENDPOINTS = {
  list: "/fraud-intelligence/transactions",
  detail: (id: string) => `/fraud-intelligence/transactions/${encodeURIComponent(id)}`,
} as const;

/**
 * DRAFT SOCKET.IO EVENTS (Pending Person 2 confirmation)
 * Consumes NEXT_PUBLIC_WS_URL readiness from shared realtime service.
 */
export const DRAFT_TRANSACTION_SOCKET_EVENTS = {
  created: "transaction:new",
  updated: "transaction:updated",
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

function filterSyntheticTransactions(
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
      tx.customerId.toLowerCase() !== filters.customerId.toLowerCase()
    ) {
      return false;
    }
    if (query) {
      const haystack = `${tx.id} ${tx.customerName} ${tx.customerId} ${tx.counterparty} ${tx.explanationSummary}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

/**
 * Fetches monitored transactions from Person 2's backend when available,
 * falling back to clearly labelled synthetic demo data in demo mode.
 */
export async function fetchMonitoredTransactions(
  filters?: TransactionFilterParams,
): Promise<TransactionFeedResult> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<MonitoredTransaction[]>(
        DRAFT_TRANSACTION_ENDPOINTS.list,
        {
          params: {
            status: filters?.status !== "all" ? filters?.status : undefined,
            riskLevel: filters?.riskLevel !== "all" ? filters?.riskLevel : undefined,
            channel: filters?.channel !== "all" ? filters?.channel : undefined,
            customerId: filters?.customerId,
            search: filters?.search,
            page: filters?.page,
            pageSize: filters?.pageSize,
          },
        },
      );
      return {
        items: response.data,
        total: response.meta?.total ?? response.data.length,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => {
      const filtered = filterSyntheticTransactions(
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
      const response = await apiClient.get<MonitoredTransaction>(
        DRAFT_TRANSACTION_ENDPOINTS.detail(transactionId),
      );
      return {
        transaction: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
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
