import { env, hasConfiguredBackend } from "@/config/env";
import { buildSyntheticSignalSummary } from "@/features/customer-intelligence/data/syntheticFoundation";
import type {
  AccountTakeoverAssessment,
  AdapterResult,
  BehaviouralBaselineSummary,
  BiometricVerificationSummary,
  CustomerIntelligenceSignalSummary,
  DeviceRecord,
  DeviceTrustLevel,
  DigitalSignatureVerificationResult,
  OnboardingRecord,
} from "@/features/customer-intelligence/types";
import { fetchCustomerById, fetchCustomers } from "@/services/api/riskpulse";
import type { CustomerSummary, RiskIndicator } from "@/types/risk";

/**
 * Session-scoped store of evaluated signal summaries keyed by customerId
 * so Person 4 (/fraud-intelligence) can inspect updated customer intelligence
 * state during the active frontend session while Person 2's backend is unavailable.
 */
const sessionSignalSummaryCache = new Map<
  string,
  CustomerIntelligenceSignalSummary
>();

export function cacheCustomerSignalSummary(
  summary: CustomerIntelligenceSignalSummary,
): void {
  sessionSignalSummaryCache.set(summary.customerId, summary);
}

export function getCachedCustomerSignalSummary(
  customerId: string,
): CustomerIntelligenceSignalSummary | null {
  return sessionSignalSummaryCache.get(customerId) ?? null;
}

export function composeCustomerSignalSummary(params: {
  customer: CustomerSummary;
  onboarding: OnboardingRecord;
  devices: readonly DeviceRecord[];
  lastSignatureResult: DigitalSignatureVerificationResult | null;
  biometricSummary: BiometricVerificationSummary;
  behaviourSummary: BehaviouralBaselineSummary;
  atoAssessment: AccountTakeoverAssessment;
}): CustomerIntelligenceSignalSummary {
  const {
    customer,
    onboarding,
    devices,
    lastSignatureResult,
    biometricSummary,
    behaviourSummary,
    atoAssessment,
  } = params;

  const deviceTrustLevel: DeviceTrustLevel = devices.some(
    (d) => d.trustLevel === "anomalous",
  )
    ? "anomalous"
    : devices.some((d) => d.trustLevel === "cryptographic_bound")
      ? "cryptographic_bound"
      : devices.some((d) => d.trustLevel === "recognized")
        ? "recognized"
        : devices.length > 0
          ? "new"
          : "unknown";

  const explainableIndicators: RiskIndicator[] = [
    ...onboarding.suspiciousIndicators,
    ...behaviourSummary.anomalyIndicators,
    ...(customer.indicators ?? []).filter(
      (ind) =>
        !onboarding.suspiciousIndicators.some((o) => o.id === ind.id) &&
        !behaviourSummary.anomalyIndicators.some((b) => b.id === ind.id),
    ),
  ];

  const combinedScore = Math.max(
    customer.riskScore,
    atoAssessment.riskScore,
    behaviourSummary.driftScore,
  );

  const summary: CustomerIntelligenceSignalSummary = {
    customerId: customer.id,
    customerName: onboarding.fullName || customer.name,
    accountStatus: onboarding.accountStatus,
    riskLevel:
      atoAssessment.requiresEscalation &&
      (atoAssessment.corroboratedRiskLevel === "critical" ||
        customer.riskLevel === "low")
        ? atoAssessment.corroboratedRiskLevel
        : customer.riskLevel,
    riskScore: combinedScore,
    onboardingStatus: onboarding.verificationStatus,
    faceVerificationStatus: biometricSummary.faceMatchStatus,
    livenessCheckStatus: biometricSummary.livenessStatus,
    deviceTrustLevel,
    registeredDeviceCount: devices.length,
    digitalSignatureVerified: Boolean(lastSignatureResult?.verified),
    behaviouralRiskSignals: behaviourSummary.anomalyIndicators.map(
      (i) => i.label,
    ),
    atoSignals: atoAssessment.supportingEvidence,
    corroboratedAtoRisk:
      atoAssessment.classification === "possible_account_takeover" ||
      atoAssessment.requiresEscalation,
    explainableIndicators,
    lastEvaluatedAt: atoAssessment.evaluatedAt,
    isSynthetic: true,
  };

  cacheCustomerSignalSummary(summary);
  return summary;
}

/**
 * Isolated API adapter for Customer Intelligence & Security.
 *
 * Uses Person 1's shared customer endpoints when available and falls back to
 * clearly labelled synthetic fixtures while Person 2's dedicated backend APIs
 * are not yet implemented.
 */
export async function loadCustomerDirectoryForIntel(): Promise<
  AdapterResult<CustomerSummary[]>
> {
  const result = await fetchCustomers();
  return {
    data: result.items,
    isSynthetic: result.isSynthetic,
    backendStatus: result.isSynthetic ? "synthetic_fallback" : "live",
    notice: result.isSynthetic
      ? "Displaying Person 1 synthetic customer directory alongside session-local Customer Intelligence state until Person 2 backend APIs are connected."
      : undefined,
  };
}

export async function loadCustomerSignalSummary(
  customerId: string,
): Promise<AdapterResult<CustomerIntelligenceSignalSummary | null>> {
  const trimmedId = customerId.trim();
  if (!trimmedId) {
    return {
      data: null,
      isSynthetic: false,
      backendStatus: "awaiting_contract",
    };
  }

  const cached = getCachedCustomerSignalSummary(trimmedId);
  if (cached) {
    return {
      data: cached,
      isSynthetic: cached.isSynthetic,
      backendStatus: hasConfiguredBackend()
        ? "awaiting_contract"
        : "synthetic_fallback",
      notice:
        "Serving live session-computed Customer Intelligence signals via isolated synthetic/local adapter (awaiting Person 2 backend endpoints).",
    };
  }

  const customerResult = await fetchCustomerById(trimmedId);
  if (!customerResult.customer) {
    return {
      data: null,
      isSynthetic: customerResult.isSynthetic,
      backendStatus: hasConfiguredBackend()
        ? "awaiting_contract"
        : "synthetic_fallback",
      notice: `Customer "${trimmedId}" was not found in the active data source.`,
    };
  }

  if (!env.enableDemoData && !hasConfiguredBackend()) {
    throw new Error(
      "Backend API is not configured and synthetic demo data is disabled.",
    );
  }

  const built = buildSyntheticSignalSummary(customerResult.customer);
  cacheCustomerSignalSummary(built);

  return {
    data: built,
    isSynthetic: true,
    backendStatus: hasConfiguredBackend()
      ? "awaiting_contract"
      : "synthetic_fallback",
    notice:
      "Person 2 dedicated Customer Intelligence backend endpoints are not yet available. Client cryptography, camera presence checks, behavioural sanitization, and ATO correlation run locally with clearly labelled synthetic fallback persistence.",
  };
}

/**
 * Stable convenience entry point for Person 4 (/fraud-intelligence) to fetch
 * CustomerIntelligenceSignalSummary keyed by customerId.
 */
export async function getCustomerIntelligenceSignalSummary(
  customerId: string,
): Promise<CustomerIntelligenceSignalSummary | null> {
  const res = await loadCustomerSignalSummary(customerId);
  return res.data;
}
