import { apiClient } from "@/lib/apiClient";
import type { CustomerIntelligenceContract } from "@/types/integrations";
import type { RiskIndicator } from "@/types/risk";
import type {
  BackendActivityTimelineItem,
  BackendBehaviourAnalysis,
  BackendBehaviourEvent,
  BackendDevice,
  BackendFraudAlert,
  BackendRiskAssessment,
  BackendTransaction,
  CustomerFullRecord,
  CustomerIntelligenceBundle,
  CustomerListItem,
  DeviceActivitySummary,
  SimpleRiskTier,
} from "../types";

export function toSimpleRiskTier(level?: string | null, score?: number): SimpleRiskTier {
  const upper = (level ?? "").toUpperCase();
  if (upper === "CRITICAL" || upper === "HIGH") return "High";
  if (upper === "MEDIUM") return "Medium";
  if (upper === "LOW") return "Low";
  if (typeof score === "number") {
    if (score >= 60) return "High";
    if (score >= 30) return "Medium";
  }
  return "Low";
}

export function formatAccountStatus(customer: {
  kycStatus: string;
  isFlagged: boolean;
  riskLevel: string;
}): string {
  const kyc = customer.kycStatus.toUpperCase();
  const risk = customer.riskLevel.toUpperCase();
  if (kyc === "REJECTED") return "Suspended";
  if (risk === "CRITICAL" || kyc === "FLAGGED") return "Restricted";
  if (customer.isFlagged || kyc === "PENDING") return "Under review";
  return "Active";
}

export async function fetchCustomerDirectory(
  search?: string,
  signal?: AbortSignal,
): Promise<CustomerListItem[]> {
  const res = await apiClient.get<{
    items: CustomerListItem[];
    pagination: { total: number };
  }>("/customers", {
    params: { search: search?.trim() || undefined, limit: 100 },
    signal,
  });
  return res.data.items ?? [];
}

export async function fetchCustomerIntelligenceBundle(
  customerId: string,
  signal?: AbortSignal,
): Promise<CustomerIntelligenceBundle> {
  const encodedId = encodeURIComponent(customerId);

  const [
    customerRes,
    activityRes,
    riskRes,
    transactionsRes,
    devicesRes,
    behaviourEventsRes,
    behaviourAnalysisRes,
    alertsRes,
  ] = await Promise.all([
    apiClient.get<{ customer: CustomerFullRecord }>(`/customers/${encodedId}`, {
      signal,
    }),
    apiClient.get<{ timeline: BackendActivityTimelineItem[] }>(
      `/customers/${encodedId}/activity`,
      { signal },
    ),
    apiClient.get<{ riskAssessments: BackendRiskAssessment[] }>(
      `/customers/${encodedId}/risk`,
      { signal },
    ),
    apiClient.get<{ items: BackendTransaction[] }>(
      `/customers/${encodedId}/transactions`,
      { params: { limit: 50 }, signal },
    ),
    apiClient.get<{ devices: BackendDevice[] }>(`/devices/${encodedId}`, {
      signal,
    }),
    apiClient.get<{ events: BackendBehaviourEvent[] }>(
      `/behaviour/${encodedId}`,
      { params: { limit: 50 }, signal },
    ),
    apiClient.get<BackendBehaviourAnalysis>(
      `/behaviour/${encodedId}/analysis`,
      { signal },
    ),
    apiClient.get<{ items: BackendFraudAlert[] }>("/alerts", {
      params: { customerId, limit: 50 },
      signal,
    }),
  ]);

  const devices = devicesRes.data.devices ?? [];
  const deviceActivities: Record<string, DeviceActivitySummary> = {};

  // Fetch per-device activity in parallel to determine real shared-device status
  const activityResults = await Promise.all(
    devices.map(async (device) => {
      try {
        const res = await apiClient.get<{
          customersSeen: Array<{
            id: string;
            externalId: string;
            fullName: string;
            email: string;
          }>;
          transactions: unknown[];
          sessions: unknown[];
        }>(`/devices/${encodeURIComponent(device.id)}/activity`, { signal });

        const customersSeen = res.data.customersSeen ?? [];
        return {
          deviceId: device.id,
          customersSeen,
          isSharedDevice: customersSeen.length > 1,
          transactionCount: res.data.transactions?.length ?? 0,
          sessionCount: res.data.sessions?.length ?? 0,
        } satisfies DeviceActivitySummary;
      } catch {
        return {
          deviceId: device.id,
          customersSeen: [],
          isSharedDevice: false,
          transactionCount: 0,
          sessionCount: 0,
        } satisfies DeviceActivitySummary;
      }
    }),
  );

  for (const item of activityResults) {
    deviceActivities[item.deviceId] = item;
  }

  return {
    customer: customerRes.data.customer,
    devices,
    deviceActivities,
    transactions: transactionsRes.data.items ?? [],
    alerts: alertsRes.data.items ?? [],
    riskAssessments: riskRes.data.riskAssessments ?? [],
    behaviourEvents: behaviourEventsRes.data.events ?? [],
    behaviourAnalysis: behaviourAnalysisRes.data,
    timeline: activityRes.data.timeline ?? [],
  };
}

export type CustomerIntelligenceSignalSummary = CustomerIntelligenceContract & {
  explainableIndicators: RiskIndicator[];
};

/**
 * Live backend summary contract consumed by the Fraud Investigation workbench.
 * Never fabricates synthetic data when unavailable.
 */
export async function getCustomerIntelligenceSignalSummary(
  customerId: string,
): Promise<CustomerIntelligenceSignalSummary | null> {
  const trimmed = customerId.trim();
  if (!trimmed) return null;

  try {
    const encodedId = encodeURIComponent(trimmed);
    const [custRes, devicesRes, analysisRes] = await Promise.all([
      apiClient.get<{ customer: CustomerFullRecord }>(`/customers/${encodedId}`),
      apiClient.get<{ devices: BackendDevice[] }>(`/devices/${encodedId}`),
      apiClient.get<BackendBehaviourAnalysis>(`/behaviour/${encodedId}/analysis`),
    ]);

    const customer = custRes.data.customer;
    const devices = devicesRes.data.devices ?? [];
    const analysis = analysisRes.data;

    const hasActiveSignature = devices.some((d) =>
      (d.signatures ?? []).some((s) => s.isActive && !s.revokedAt),
    );
    const hasTrustedDevice = devices.some((d) => d.isTrusted);

    const explainableIndicators: RiskIndicator[] = [];

    if (customer.kycStatus === "FLAGGED" || customer.kycStatus === "REJECTED") {
      explainableIndicators.push({
        id: `kyc-${customer.id}`,
        label:
          customer.kycStatus === "REJECTED"
            ? "Identity verification failed"
            : "Identity verification requires review",
        category: "identity",
        severity: customer.kycStatus === "REJECTED" ? "high" : "medium",
        description: `Customer KYC status is currently ${customer.kycStatus}.`,
        timestamp: customer.updatedAt,
      });
    }

    if (devices.some((d) => !d.isTrusted)) {
      explainableIndicators.push({
        id: `device-untrusted-${customer.id}`,
        label: "Unrecognised device detected",
        category: "device",
        severity: "medium",
        description: "One or more devices linked to this customer are not marked trusted.",
      });
    }

    for (const ind of analysis.indicators ?? []) {
      const sev = ind.severity.toLowerCase();
      explainableIndicators.push({
        id: `beh-${customer.id}-${ind.code}`,
        label: ind.code.replace(/_/g, " "),
        category: "behavioural",
        severity:
          sev === "high" || sev === "critical"
            ? "high"
            : sev === "medium"
              ? "medium"
              : "low",
        description: ind.description,
      });
    }

    return {
      customerId: customer.id,
      onboardingStatus: customer.kycStatus.toLowerCase(),
      faceVerificationStatus: "not_available",
      livenessCheckStatus: "not_available",
      deviceTrustLevel: hasActiveSignature
        ? "cryptographic_bound"
        : hasTrustedDevice
          ? "recognized"
          : devices.length > 0
            ? "new"
            : "unknown",
      digitalSignatureVerified: hasActiveSignature,
      behaviouralRiskSignals: analysis.deviationDetected
        ? analysis.indicators.map((i) => i.description)
        : [],
      explainableIndicators,
    };
  } catch {
    return null;
  }
}
