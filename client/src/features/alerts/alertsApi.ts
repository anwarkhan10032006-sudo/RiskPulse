import { apiClient } from "@/lib/apiClient";
import { formatAlertCopy } from "./formatAlertMessage";
import type {
  AlertAssigneeOption,
  AlertBackendStatus,
  AlertSeverity,
  LiveAlertRecord,
} from "./types";

interface BackendAlertDto {
  id: string;
  customerId: string;
  title: string;
  description: string;
  riskScore: number;
  riskLevel: string;
  status: AlertBackendStatus;
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string; role?: string } | null;
  escalatedAt?: string | null;
  escalationReason?: string | null;
  resolutionNote?: string | null;
  convertedCaseId?: string | null;
  createdAt: string;
  updatedAt: string;
  customer?: {
    id: string;
    externalId: string;
    fullName: string;
  } | null;
  transaction?: {
    id: string;
    amount: number;
    currency: string;
    channel: string;
    status: string;
    location?: string | null;
    country?: string | null;
    timestamp: string;
  } | null;
  riskAssessment?: {
    riskScore?: number;
    triggeredSignals?: unknown;
    explanations?: unknown;
  } | null;
}

const RULE_TEXT_FALLBACKS: Record<string, string> = {
  VELOCITY_CRITICAL_BURST: "Unusually rapid burst of transactions detected.",
  VELOCITY_ELEVATED_FREQUENCY: "Elevated transaction frequency over a short period.",
  AMOUNT_EXTREME_DEVIATION: "Transfer amount far exceeded the customer's typical range.",
  AMOUNT_HIGH_DEVIATION: "Transfer amount was significantly above the usual average.",
  AMOUNT_MONTHLY_VOLUME_SPIKE: "Transfer approached or exceeded expected monthly volume.",
  DEVICE_UNTRUSTED_HIGH_VALUE: "High-value transfer submitted from an unrecognised device.",
  DEVICE_UNTRUSTED: "Activity originated from an unverified device.",
  DEVICE_MISSING_SIGNATURE: "Device lacked a verified cryptographic signature.",
  IP_NEW_UNSEEN_ADDRESS: "Activity came from a previously unseen network address.",
  LOCATION_IMPOSSIBLE_TRAVEL: "Rapid location jump observed between recent transactions.",
  LOCATION_COUNTRY_MISMATCH: "Transaction country differed from the customer's profile.",
  CONTEXT_RECENT_PROFILE_CHANGE: "Profile or beneficiary details were modified shortly before the transfer.",
  CONTEXT_BEHAVIOURAL_DEVIATION: "Recent session timing differed from normal behaviour.",
  TX_NEW_BENEFICIARY_RAPID_TRANSFER: "Immediate payout sent to a newly added unverified recipient.",
  TX_RAPID_FUND_MOVEMENT: "Rapid outward transfers sent across multiple recipients.",
  TX_SPLITTING_STRUCTURING: "Multiple smaller transfers sent in quick succession.",
  TX_CROSS_ACCOUNT_CORRELATION: "Shared device, network, or recipient overlap with another account.",
  STATISTICAL_OUTLIER: "Transaction deviated sharply from recent account history.",
};

function cleanPlainText(raw: string): string {
  return raw
    .replace(/\[(?:SIMULATION|SYNTHETIC DEMO)\]\s*/gi, "")
    .replace(/\bSHARED_BENEFICIARY\b/g, "shared recipient")
    .replace(/\bSHARED_DEVICE\b/g, "shared device")
    .replace(/\bSHARED_IP\b/g, "shared network address")
    .replace(/\s+/g, " ")
    .trim();
}

function mapSeverity(level?: string | null): AlertSeverity {
  const upper = (level ?? "").toUpperCase();
  if (upper === "CRITICAL") return "critical";
  if (upper === "HIGH") return "high";
  if (upper === "MEDIUM") return "medium";
  return "low";
}

function extractSupportingEvidence(dto: BackendAlertDto): string[] {
  const items: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (text: string) => {
    const cleaned = cleanPlainText(text);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      items.push(cleaned);
    }
  };

  const signals = dto.riskAssessment?.triggeredSignals;
  if (Array.isArray(signals)) {
    for (const sig of signals) {
      if (sig && typeof sig === "object") {
        const record = sig as { code?: unknown; description?: unknown };
        if (typeof record.description === "string" && record.description.trim()) {
          pushUnique(record.description);
        } else if (typeof record.code === "string") {
          pushUnique(
            RULE_TEXT_FALLBACKS[record.code] ??
              `Unusual ${record.code.replace(/_/g, " ").toLowerCase()} observed.`,
          );
        }
      }
    }
  }

  if (items.length === 0 && Array.isArray(dto.riskAssessment?.explanations)) {
    for (const exp of dto.riskAssessment.explanations) {
      if (typeof exp === "string" && exp.trim()) {
        pushUnique(exp);
      }
    }
  }

  return items;
}

function mapAlertRecord(dto: BackendAlertDto): LiveAlertRecord {
  const formatted = formatAlertCopy({
    title: dto.title,
    description: dto.description,
    riskLevel: dto.riskLevel,
    riskScore: dto.riskScore ?? dto.riskAssessment?.riskScore ?? 0,
    transaction: dto.transaction ?? null,
    triggeredSignals: dto.riskAssessment?.triggeredSignals,
  });

  return {
    id: dto.id,
    title: formatted.title,
    reason: formatted.reason,
    shortReason: formatted.shortReason,
    severity: mapSeverity(dto.riskLevel),
    riskScore: Math.round(
      dto.riskScore ?? dto.riskAssessment?.riskScore ?? 0,
    ),
    status: dto.status,
    isUnread: dto.status === "OPEN",
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    customerId: dto.customerId,
    customerName: dto.customer?.fullName ?? "Customer Account",
    customerExternalId: dto.customer?.externalId ?? dto.customerId,
    assignedToId: dto.assignedToId ?? dto.assignedTo?.id ?? null,
    assignedToName: dto.assignedTo?.name ?? null,
    escalatedAt: dto.escalatedAt ?? null,
    escalationReason: dto.escalationReason ?? null,
    resolutionNote: dto.resolutionNote ?? null,
    convertedCaseId: dto.convertedCaseId ?? null,
    transaction: dto.transaction
      ? {
          id: dto.transaction.id,
          amount: dto.transaction.amount,
          currency: dto.transaction.currency,
          channel: dto.transaction.channel,
          status: dto.transaction.status,
          location: dto.transaction.location ?? null,
          country: dto.transaction.country ?? null,
          timestamp: dto.transaction.timestamp,
        }
      : null,
    supportingEvidence: extractSupportingEvidence(dto),
  };
}

export async function fetchLiveAlerts(
  signal?: AbortSignal,
): Promise<LiveAlertRecord[]> {
  const res = await apiClient.get<{ items: BackendAlertDto[] }>("/alerts", {
    params: { limit: 100 },
    timeoutMs: 20000,
    signal,
  });
  return (res.data.items ?? []).map(mapAlertRecord);
}

export async function fetchAlertDetail(
  alertId: string,
  signal?: AbortSignal,
): Promise<LiveAlertRecord> {
  const res = await apiClient.get<{ alert: BackendAlertDto }>(
    `/alerts/${encodeURIComponent(alertId)}`,
    { timeoutMs: 15000, signal },
  );
  return mapAlertRecord(res.data.alert);
}

export async function fetchAlertAssignees(
  signal?: AbortSignal,
): Promise<AlertAssigneeOption[]> {
  try {
    const res = await apiClient.get<{
      assignees?: AlertAssigneeOption[];
      items?: AlertAssigneeOption[];
    }>("/cases/assignees/list", { timeoutMs: 15000, signal });
    return res.data.assignees ?? res.data.items ?? [];
  } catch {
    return [];
  }
}

export async function acknowledgeLiveAlert(
  alertId: string,
): Promise<LiveAlertRecord> {
  const res = await apiClient.patch<{ alert: BackendAlertDto }>(
    `/alerts/${encodeURIComponent(alertId)}/acknowledge`,
  );
  return mapAlertRecord(res.data.alert);
}

export async function assignLiveAlert(
  alertId: string,
  assignedToId: string | null,
): Promise<LiveAlertRecord> {
  const res = await apiClient.patch<{ alert: BackendAlertDto }>(
    `/alerts/${encodeURIComponent(alertId)}/assign`,
    { assignedToId },
  );
  return mapAlertRecord(res.data.alert);
}

export async function escalateLiveAlert(
  alertId: string,
  reason: string,
): Promise<LiveAlertRecord> {
  const res = await apiClient.patch<{ alert: BackendAlertDto }>(
    `/alerts/${encodeURIComponent(alertId)}/escalate`,
    { reason: reason.trim() },
  );
  return mapAlertRecord(res.data.alert);
}

export async function resolveLiveAlert(
  alertId: string,
  status: "RESOLVED" | "FALSE_POSITIVE",
  resolutionNote?: string,
): Promise<LiveAlertRecord> {
  const res = await apiClient.patch<{ alert: BackendAlertDto }>(
    `/alerts/${encodeURIComponent(alertId)}/resolve`,
    {
      status,
      resolutionNote: resolutionNote?.trim() || undefined,
    },
  );
  return mapAlertRecord(res.data.alert);
}

export async function createCaseFromAlert(alertId: string): Promise<{
  alert: LiveAlertRecord;
  caseId: string;
  caseNumber: string;
}> {
  const res = await apiClient.post<{
    alert: BackendAlertDto;
    investigationCase: { id: string; caseNumber: string };
  }>(`/alerts/${encodeURIComponent(alertId)}/convert-to-case`);

  return {
    alert: mapAlertRecord(res.data.alert),
    caseId: res.data.investigationCase.id,
    caseNumber: res.data.investigationCase.caseNumber,
  };
}

export function buildAlertsCsv(alerts: LiveAlertRecord[]): string {
  const header =
    "id,title,customerName,customerExternalId,riskLevel,riskScore,status,assignedTo,createdAt,reason";
  const rows = alerts.map((a) =>
    [
      a.id,
      `"${a.title.replace(/"/g, '""')}"`,
      `"${a.customerName.replace(/"/g, '""')}"`,
      a.customerExternalId,
      a.severity.toUpperCase(),
      a.riskScore,
      a.status,
      `"${(a.assignedToName ?? "Unassigned").replace(/"/g, '""')}"`,
      a.createdAt,
      `"${a.reason.replace(/"/g, '""')}"`,
    ].join(","),
  );
  return [header, ...rows].join("\n");
}
