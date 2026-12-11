import type { PaginationParams } from "@/types/api";
import type { RiskIndicator, RiskLevel } from "@/types/risk";

/**
 * Explicit lifecycle states for monitored transactions.
 * Held, pending, failed, and completed must always be distinguished in UI.
 */
export type TransactionStatus = "held" | "pending" | "failed" | "completed";

export type TransactionChannel =
  | "bank_transfer"
  | "card"
  | "upi_instant"
  | "wallet"
  | "wire";

export interface MonitoredTransaction {
  id: string;
  accountId: string;
  customerId: string;
  customerName: string;
  amount: number;
  currency: string;
  status: TransactionStatus;
  channel: TransactionChannel;
  counterparty: string;
  location?: string;
  deviceId?: string;
  riskScore: number;
  riskLevel: RiskLevel;
  /** Explainable risk indicators contributing to the score (never proof of fraud). */
  indicators: RiskIndicator[];
  explanationSummary: string;
  baselineAverageAmount?: number;
  recommendedAction?: string;
  modelVersion?: string;
  evaluationDurationMs?: number;
  linkedCaseId?: string;
  timestamp: string;
  isSynthetic?: boolean;
}

export interface TransactionFilterParams extends PaginationParams {
  status?: TransactionStatus | "all";
  riskLevel?: RiskLevel | "all";
  customerId?: string;
  channel?: TransactionChannel | "all";
}

export interface TransactionFeedResult {
  items: MonitoredTransaction[];
  total: number;
  isSynthetic: boolean;
}
