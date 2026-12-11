export type AlertSeverity = "critical" | "high" | "medium" | "low";

export type AlertBackendStatus =
  | "OPEN"
  | "ACKNOWLEDGED"
  | "INVESTIGATING"
  | "RESOLVED"
  | "FALSE_POSITIVE";

export interface AlertAssigneeOption {
  id: string;
  name: string;
  role: string;
}

export interface AlertTransactionSummary {
  id: string;
  amount: number;
  currency: string;
  channel: string;
  status: string;
  location: string | null;
  country: string | null;
  timestamp: string;
}

export interface LiveAlertRecord {
  id: string;
  title: string;
  reason: string;
  shortReason: string;
  severity: AlertSeverity;
  riskScore: number;
  status: AlertBackendStatus;
  isUnread: boolean;
  createdAt: string;
  updatedAt: string;
  customerId: string;
  customerName: string;
  customerExternalId: string;
  assignedToId: string | null;
  assignedToName: string | null;
  escalatedAt: string | null;
  escalationReason: string | null;
  resolutionNote: string | null;
  convertedCaseId: string | null;
  transaction: AlertTransactionSummary | null;
  supportingEvidence: string[];
}
