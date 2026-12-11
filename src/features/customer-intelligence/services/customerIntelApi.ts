import { env, hasConfiguredBackend } from "@/config/env";
import { buildSyntheticSignalSummary } from "@/features/customer-intelligence/data/syntheticFoundation";
import type {
  AccountTakeoverAssessment,
  AdapterResult,
  BehaviouralBaselineSummary,
  BiometricVerificationSummary,
  CustomerIntelligenceSignalSummary,
  CustomerOnboardingInput,
  DeviceRecord,
  DeviceTrustLevel,
  DigitalSignatureVerificationResult,
  OnboardingRecord,
  SanitizedBehaviourEvent,
} from "@/features/customer-intelligence/types";
import {
  apiClient,
  getAuthToken,
  isBackendUnavailableError,
} from "@/services/api/client";
import { fetchCustomerById, fetchCustomers } from "@/services/api/riskpulse";
import type { CustomerSummary, RiskIndicator } from "@/types/risk";

interface BackendDeviceSignature {
  id: string;
  publicKey: string;
  algorithm: string;
  isActive: boolean;
  registeredAt: string;
}

interface BackendDeviceDto {
  id: string;
  customerId: string;
  fingerprintHash: string;
  deviceName: string | null;
  os: string | null;
  browser: string | null;
  isTrusted: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  signatures?: BackendDeviceSignature[];
}

interface BackendBehaviourEventDto {
  id: string;
  customerId: string;
  sessionId: string | null;
  deviceId: string | null;
  eventType: string;
  actionCategory: string;
  durationMs: number | null;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

interface BackendBehaviourAnalysisDto {
  customerId: string;
  totalEventsAnalyzed: number;
  hasBaseline: boolean;
  baseline: {
    eventCount: number;
    avgDurationMs: number | null;
    eventsPerMinute: number | null;
    actionCategoryDistribution: Record<string, number>;
  };
  recentWindow: {
    windowType: string;
    sessionId: string | null;
    eventCount: number;
    avgDurationMs: number | null;
    eventsPerMinute: number | null;
  };
  deviationDetected: boolean;
  indicators: Array<{
    code: string;
    severity: "LOW" | "MEDIUM" | "HIGH";
    description: string;
  }>;
}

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

function canUseLiveBackend(): boolean {
  return hasConfiguredBackend() && Boolean(getAuthToken());
}

function mapVolumeTierToAmount(tier: CustomerOnboardingInput["monthlyVolumeTier"]): number {
  if (tier === "under_5k") return 3000;
  if (tier === "5k_to_25k") return 15000;
  if (tier === "25k_to_100k") return 60000;
  return 150000;
}

function mapOnboardingStatusToKyc(
  status: OnboardingRecord["verificationStatus"],
): "PENDING" | "VERIFIED" | "REJECTED" | "FLAGGED" {
  if (status === "verified") return "VERIFIED";
  if (status === "flagged") return "FLAGGED";
  return "PENDING";
}

function mapBackendDeviceToRecord(dto: BackendDeviceDto): DeviceRecord {
  const activeSig = dto.signatures?.[0];
  return {
    deviceId: dto.id,
    customerId: dto.customerId,
    deviceReference: dto.fingerprintHash,
    platformSummary: dto.deviceName ?? dto.os ?? "Registered Device",
    browserFamily: dto.browser ?? "Unknown Browser",
    timezone: "Server Recorded",
    trustLevel: activeSig
      ? "cryptographic_bound"
      : dto.isTrusted
        ? "recognized"
        : "new",
    cryptographicKeyId: activeSig?.id,
    firstSeenAt: dto.firstSeenAt,
    lastSeenAt: dto.lastSeenAt,
    isNewDevice: !dto.isTrusted,
    unusualReasons: dto.isTrusted
      ? []
      : ["Device marked untrusted in backend registry."],
    activityHistory: [
      {
        id: `srv-dev-${dto.id}`,
        deviceId: dto.id,
        timestamp: dto.lastSeenAt,
        action: activeSig ? "KEY_BOUND" : "DEVICE_REGISTERED",
        detail: `${dto.deviceName ?? dto.os ?? "Device"} (${dto.browser ?? "Browser"})${
          activeSig ? ` · Key ${activeSig.algorithm}` : ""
        }`,
        flagged: !dto.isTrusted,
      },
    ],
    isSynthetic: false,
  };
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
    isSynthetic:
      Boolean(customer.isSynthetic) &&
      devices.every((d) => d.isSynthetic) &&
      behaviourSummary.isSynthetic,
  };

  cacheCustomerSignalSummary(summary);
  return summary;
}

export async function loadCustomerDirectoryForIntel(): Promise<
  AdapterResult<CustomerSummary[]>
> {
  const result = await fetchCustomers();
  return {
    data: result.items,
    isSynthetic: result.isSynthetic,
    backendStatus: result.isSynthetic ? "synthetic_fallback" : "live",
    notice: result.isSynthetic
      ? "Displaying synthetic customer directory until backend APIs are connected."
      : "Connected to live PostgreSQL customer, device, and behavioural endpoints. Biometric reference matching remains client-side manual fallback.",
  };
}

export async function createCustomerRemote(
  record: OnboardingRecord,
): Promise<{ customerId: string; isSynthetic: boolean }> {
  if (!canUseLiveBackend()) {
    if (env.enableDemoData) {
      return { customerId: record.customerId, isSynthetic: true };
    }
    throw new Error("Authentication required to create customer records on backend.");
  }

  try {
    const res = await apiClient.post<{ customer: { id: string } }>("/customers", {
      externalId: record.customerId,
      fullName: record.fullName,
      email: record.email,
      phone: record.phone,
      kycStatus: mapOnboardingStatusToKyc(record.verificationStatus),
      country: record.country || "Unknown",
      expectedMonthlyVolume: mapVolumeTierToAmount(record.monthlyVolumeTier),
    });
    return { customerId: res.data.customer.id, isSynthetic: false };
  } catch (error) {
    if (isBackendUnavailableError(error) && env.enableDemoData) {
      return { customerId: record.customerId, isSynthetic: true };
    }
    throw error;
  }
}

export async function updateCustomerRemote(
  customerId: string,
  updated: OnboardingRecord,
): Promise<{ isSynthetic: boolean }> {
  if (!canUseLiveBackend()) {
    if (env.enableDemoData) {
      return { isSynthetic: true };
    }
    throw new Error("Authentication required to update customer records on backend.");
  }

  try {
    await apiClient.patch(`/customers/${encodeURIComponent(customerId)}`, {
      fullName: updated.fullName,
      email: updated.email,
      phone: updated.phone,
      kycStatus: mapOnboardingStatusToKyc(updated.verificationStatus),
      isFlagged:
        updated.accountStatus === "under_review" ||
        updated.accountStatus === "restricted" ||
        updated.verificationStatus === "flagged",
    });
    return { isSynthetic: false };
  } catch (error) {
    if (isBackendUnavailableError(error) && env.enableDemoData) {
      return { isSynthetic: true };
    }
    throw error;
  }
}

export async function fetchCustomerDevicesRemote(
  customerId: string,
): Promise<{ devices: DeviceRecord[]; isSynthetic: boolean } | null> {
  if (!canUseLiveBackend()) {
    if (env.enableDemoData) return null;
    throw new Error("Authentication required to load customer devices from backend.");
  }

  try {
    const res = await apiClient.get<{ devices: BackendDeviceDto[] }>(
      `/devices/${encodeURIComponent(customerId)}`,
    );
    return {
      devices: res.data.devices.map(mapBackendDeviceToRecord),
      isSynthetic: false,
    };
  } catch (error) {
    if (isBackendUnavailableError(error)) return null;
    throw error;
  }
}

export async function registerCustomerDeviceRemote(params: {
  customerId: string;
  fingerprintHash: string;
  deviceName: string;
  os: string;
  browser: string;
  isTrusted: boolean;
  publicKeyPem?: string;
}): Promise<{ device: DeviceRecord; isSynthetic: boolean } | null> {
  if (!canUseLiveBackend()) {
    if (env.enableDemoData) return null;
    throw new Error("Authentication required to register devices on backend.");
  }

  try {
    const res = await apiClient.post<{ device: BackendDeviceDto }>(
      "/devices/register",
      {
        customerId: params.customerId,
        fingerprintHash: params.fingerprintHash,
        deviceName: params.deviceName,
        os: params.os,
        browser: params.browser,
        isTrusted: params.isTrusted,
        ...(params.publicKeyPem
          ? { publicKey: params.publicKeyPem, algorithm: "ECDSA-P256" }
          : {}),
      },
    );
    return {
      device: mapBackendDeviceToRecord(res.data.device),
      isSynthetic: false,
    };
  } catch (error) {
    if (isBackendUnavailableError(error)) return null;
    throw error;
  }
}

export async function verifyDeviceSignatureRemote(params: {
  deviceId: string;
  keyId: string;
  challengeId: string;
  challenge: string;
  derSignatureBase64: string;
}): Promise<DigitalSignatureVerificationResult | null> {
  if (!canUseLiveBackend()) {
    if (env.enableDemoData) return null;
    throw new Error("Authentication required for backend signature verification.");
  }

  try {
    const res = await apiClient.post<{
      verified: boolean;
      deviceId: string;
      algorithm: string | null;
      reason?: string;
    }>("/devices/verify", {
      deviceId: params.deviceId,
      challenge: params.challenge,
      signatureBase64: params.derSignatureBase64,
    });

    return {
      verified: res.data.verified,
      keyId: params.keyId,
      challengeId: params.challengeId,
      algorithm: "ECDSA-P256-SHA256",
      verificationMode: "server_verified",
      verifiedAt: new Date().toISOString(),
      rejectionReason: res.data.reason,
      assuranceNote:
        "Verified on Person 2 backend (POST /api/devices/verify) against PostgreSQL public key. Proves key possession only, not human identity.",
      isSynthetic: false,
    };
  } catch (error) {
    if (isBackendUnavailableError(error)) return null;
    throw error;
  }
}

export async function ingestBehaviourEventRemote(
  event: SanitizedBehaviourEvent,
): Promise<void> {
  if (!canUseLiveBackend()) return;
  try {
    await apiClient.post("/behaviour/events", {
      customerId: event.customerId,
      eventType: event.eventType,
      actionCategory: event.targetSection.toUpperCase(),
      durationMs: event.durationMs,
      metadata: {
        ...event.metadataSummary,
        clientSessionId: event.sessionId,
      },
    });
  } catch {
    // Non-blocking telemetry flush
  }
}

export async function fetchCustomerBehaviourRemote(customerId: string): Promise<{
  events: SanitizedBehaviourEvent[];
  analysis: BackendBehaviourAnalysisDto;
} | null> {
  if (!canUseLiveBackend()) {
    if (env.enableDemoData) return null;
    throw new Error("Authentication required to load customer behaviour telemetry.");
  }

  try {
    const [eventsRes, analysisRes] = await Promise.all([
      apiClient.get<{ events: BackendBehaviourEventDto[] }>(
        `/behaviour/${encodeURIComponent(customerId)}`,
        { params: { limit: 25 } },
      ),
      apiClient.get<BackendBehaviourAnalysisDto>(
        `/behaviour/${encodeURIComponent(customerId)}/analysis`,
      ),
    ]);

    const mappedEvents: SanitizedBehaviourEvent[] = eventsRes.data.events.map(
      (e) => ({
        id: e.id,
        customerId: e.customerId,
        sessionId: e.sessionId ?? "backend-session",
        eventType: "SECTION_NAVIGATION",
        timestamp: e.timestamp,
        targetSection: e.eventType,
        durationMs: e.durationMs ?? undefined,
        metadataSummary: { actionCategory: e.actionCategory },
      }),
    );

    return {
      events: mappedEvents,
      analysis: analysisRes.data,
    };
  } catch (error) {
    if (isBackendUnavailableError(error)) return null;
    throw error;
  }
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
      backendStatus: canUseLiveBackend() ? "live" : "synthetic_fallback",
    };
  }

  const customerResult = await fetchCustomerById(trimmedId);
  if (!customerResult.customer) {
    return {
      data: null,
      isSynthetic: customerResult.isSynthetic,
      backendStatus: canUseLiveBackend() ? "live" : "synthetic_fallback",
      notice: `Customer "${trimmedId}" was not found in the active data source.`,
    };
  }

  if (!env.enableDemoData && !hasConfiguredBackend()) {
    throw new Error(
      "Backend API is not configured and synthetic demo data is disabled.",
    );
  }

  const built = buildSyntheticSignalSummary(customerResult.customer);
  if (!customerResult.isSynthetic && canUseLiveBackend()) {
    const [devicesRes, behaviourRes] = await Promise.all([
      fetchCustomerDevicesRemote(customerResult.customer.id),
      fetchCustomerBehaviourRemote(customerResult.customer.id),
    ]);
    if (devicesRes) {
      built.registeredDeviceCount = devicesRes.devices.length;
      built.deviceTrustLevel = devicesRes.devices.some(
        (d) => d.cryptographicKeyId,
      )
        ? "cryptographic_bound"
        : devicesRes.devices.some((d) => !d.isNewDevice)
          ? "recognized"
          : devicesRes.devices.length > 0
            ? "new"
            : "unknown";
      built.digitalSignatureVerified = devicesRes.devices.some((d) =>
        Boolean(d.cryptographicKeyId),
      );
    }
    if (behaviourRes?.analysis.deviationDetected) {
      built.behaviouralRiskSignals = behaviourRes.analysis.indicators.map(
        (i) => i.description,
      );
    }
    built.isSynthetic = false;
  }

  cacheCustomerSignalSummary(built);

  return {
    data: built,
    isSynthetic: built.isSynthetic,
    backendStatus: built.isSynthetic ? "synthetic_fallback" : "live",
  };
}

export async function getCustomerIntelligenceSignalSummary(
  customerId: string,
): Promise<CustomerIntelligenceSignalSummary | null> {
  const res = await loadCustomerSignalSummary(customerId);
  return res.data;
}
