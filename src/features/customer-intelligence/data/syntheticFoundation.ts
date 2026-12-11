import type {
  CustomerIntelligenceSignalSummary,
  ProposedEndpointSpec,
} from "@/features/customer-intelligence/types";
import type { CustomerSummary } from "@/types/risk";

/**
 * Proposed REST API contracts to coordinate with Person 2 (Backend).
 * None of these endpoints are assumed to exist on origin/Backend yet.
 */
export const PROPOSED_PERSON2_ENDPOINTS: ProposedEndpointSpec[] = [
  {
    id: "customers-create",
    domain: "customer",
    method: "POST",
    path: "/customers",
    purpose: "Create customer onboarding profile and metadata record",
    requestSummary: "{ fullName, email, phone, accountType, documentType, documentDigestSha256 }",
    responseSummary: "CustomerSummary & OnboardingRecord",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "customers-list",
    domain: "customer",
    method: "GET",
    path: "/customers",
    purpose: "List monitored customers (shared with Person 1)",
    requestSummary: "Optional pagination/filter query params",
    responseSummary: "CustomerSummary[]",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "customers-get",
    domain: "customer",
    method: "GET",
    path: "/customers/:id",
    purpose: "Fetch customer profile and risk indicators (shared with Person 1)",
    requestSummary: "Path param :id",
    responseSummary: "CustomerSummary",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "devices-register",
    domain: "device",
    method: "POST",
    path: "/devices/register",
    purpose: "Register permitted non-invasive device reference for a customer",
    requestSummary: "{ customerId, deviceReference, platformSummary, browserFamily, timezone }",
    responseSummary: "DeviceRecord",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "devices-list",
    domain: "device",
    method: "GET",
    path: "/devices/:customerId",
    purpose: "Retrieve known devices and device activity history for a customer",
    requestSummary: "Path param :customerId",
    responseSummary: "DeviceRecord[]",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "devices-verify",
    domain: "device",
    method: "POST",
    path: "/devices/verify",
    purpose: "Evaluate device posture and cryptographic attestation status",
    requestSummary: "{ customerId, deviceId, challengeId?, signatureBase64? }",
    responseSummary: "{ trustLevel, isNewDevice, unusualReasons }",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "signatures-register-key",
    domain: "signature",
    method: "POST",
    path: "/signatures/keys",
    purpose: "Register client ECDSA P-256 public key (SPKI/JWK public fields only)",
    requestSummary: "{ customerId, deviceId, publicKeySpkiBase64, algorithm: 'ECDSA-P256' }",
    responseSummary: "{ keyId, registeredAt }",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "signatures-challenge",
    domain: "signature",
    method: "POST",
    path: "/signatures/challenge",
    purpose: "Issue fresh single-use nonce challenge to prevent replay attacks",
    requestSummary: "{ customerId, deviceId, keyId }",
    responseSummary: "DigitalSignatureChallenge",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "signatures-verify",
    domain: "signature",
    method: "POST",
    path: "/signatures/verify",
    purpose: "Verify ECDSA SHA-256 signature using registered public key and consume challenge",
    requestSummary: "{ keyId, challengeId, signatureBase64 }",
    responseSummary: "DigitalSignatureVerificationResult",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "behaviour-events",
    domain: "behaviour",
    method: "POST",
    path: "/behaviour/events",
    purpose: "Ingest privacy-safe interaction metadata (no keystrokes, passwords, or private text)",
    requestSummary: "{ customerId, sessionId, events: [{ type, timestamp, durationMs }] }",
    responseSummary: "{ acceptedCount }",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "behaviour-get",
    domain: "behaviour",
    method: "GET",
    path: "/behaviour/:customerId",
    purpose: "Fetch customer behavioural metadata timeline",
    requestSummary: "Path param :customerId",
    responseSummary: "BehaviouralTimelineEvent[]",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "behaviour-analysis",
    domain: "behaviour",
    method: "GET",
    path: "/behaviour/:customerId/analysis",
    purpose: "Retrieve customer behavioural baseline and drift indicators",
    requestSummary: "Path param :customerId",
    responseSummary: "BehaviouralBaselineSummary",
    status: "proposed_awaiting_person_2",
  },
  {
    id: "intel-summary",
    domain: "summary",
    method: "GET",
    path: "/customers/:id/intelligence-summary",
    purpose: "Read-model contract consumed by Person 3 UI and Person 4 Fraud Investigation",
    requestSummary: "Path param :id",
    responseSummary: "CustomerIntelligenceSignalSummary",
    status: "proposed_awaiting_person_2",
  },
];

/**
 * Builds an explicitly labelled synthetic Phase 1 signal summary derived from
 * an existing CustomerSummary record. Does not simulate live biometric or ATO evaluation.
 */
export function buildSyntheticSignalSummary(
  customer: CustomerSummary,
): CustomerIntelligenceSignalSummary {
  const explainableIndicators = customer.indicators ?? [];
  const behaviouralSignals = explainableIndicators
    .filter((ind) => ind.category === "behavioural")
    .map((ind) => ind.label);

  const hasDeviceIndicator = explainableIndicators.some(
    (ind) => ind.category === "device",
  );
  const hasMultipleSignals = explainableIndicators.length >= 2;

  return {
    customerId: customer.id,
    customerName: customer.name,
    accountStatus: customer.accountStatus,
    riskLevel: customer.riskLevel,
    riskScore: customer.riskScore,
    onboardingStatus: "under_review",
    faceVerificationStatus: "not_started",
    livenessCheckStatus: "not_started",
    deviceTrustLevel: hasDeviceIndicator ? "anomalous" : "recognized",
    registeredDeviceCount: 1,
    digitalSignatureVerified: false,
    behaviouralRiskSignals:
      behaviouralSignals.length > 0
        ? behaviouralSignals
        : ["Baseline profiling pending Phase 3 integration"],
    atoSignals: hasMultipleSignals
      ? explainableIndicators.map((ind) => ind.label)
      : [],
    corroboratedAtoRisk:
      hasMultipleSignals &&
      (customer.riskLevel === "high" || customer.riskLevel === "critical"),
    explainableIndicators,
    lastEvaluatedAt: customer.lastActivityAt,
    isSynthetic: true,
  };
}
