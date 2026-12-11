import type { CustomerIntelligenceContract } from "@/types/integrations";
import type { AccountStatus, RiskIndicator, RiskLevel } from "@/types/risk";

/**
 * Navigation tabs inside the Customer Intelligence workspace.
 * Phase 1 mounts the overview/contracts tab and phase-gated section placeholders.
 */
export type CustomerIntelligenceSectionId =
  | "overview"
  | "onboarding"
  | "devices-signatures"
  | "biometrics-liveness"
  | "behaviour-ato";

export type BackendContractStatus =
  | "awaiting_contract"
  | "synthetic_fallback"
  | "live";

export interface AdapterResult<T> {
  data: T;
  isSynthetic: boolean;
  backendStatus: BackendContractStatus;
  notice?: string;
}

/**
 * Read-only client runtime check for security-sensitive Browser APIs.
 * Never prompts for permissions or generates keys during Phase 1 inspection.
 */
export interface BrowserCapabilityReport {
  checkedOnClient: boolean;
  isSecureContext: boolean;
  webCryptoAvailable: boolean;
  mediaDevicesAvailable: boolean;
  indexedDbAvailable: boolean;
}

export type OnboardingVerificationStatus =
  | "not_started"
  | "pending_documents"
  | "under_review"
  | "verified"
  | "flagged";

export type BiometricCheckStatus =
  | "not_started"
  | "consent_required"
  | "verified"
  | "manual_fallback"
  | "failed";

export type LivenessStatus =
  | "not_started"
  | "passed_heuristic"
  | "failed"
  | "unsupported";

export type DeviceTrustLevel = "unknown" | "new" | "recognized" | "cryptographic_bound" | "anomalous";

export interface OnboardingRecord {
  customerId: string;
  fullName: string;
  email: string;
  phone?: string;
  accountType?: string;
  documentType?: string;
  documentDigestSha256?: string;
  verificationStatus: OnboardingVerificationStatus;
  completionPercent: number;
  suspiciousIndicators: string[];
  updatedAt: string;
  isSynthetic: boolean;
}

export interface DeviceRecord {
  deviceId: string;
  customerId: string;
  deviceReference: string;
  platformSummary: string;
  browserFamily: string;
  timezone: string;
  trustLevel: DeviceTrustLevel;
  cryptographicKeyId?: string;
  firstSeenAt: string;
  lastSeenAt: string;
  isNewDevice: boolean;
  unusualReasons: string[];
  isSynthetic: boolean;
}

export interface DigitalSignatureChallenge {
  challengeId: string;
  customerId: string;
  deviceId: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  isSynthetic: boolean;
}

export interface DigitalSignatureVerificationResult {
  verified: boolean;
  keyId: string;
  challengeId: string;
  algorithm: "ECDSA-P256-SHA256";
  verifiedAt: string;
  /**
   * Explicitly states security scope: a signature proves key possession,
   * never human identity on its own.
   */
  assuranceNote: string;
  isSynthetic: boolean;
}

export interface BiometricVerificationSummary {
  customerId: string;
  consentGranted: boolean;
  faceDetectionStatus: BiometricCheckStatus;
  faceMatchStatus: BiometricCheckStatus;
  matchConfidence?: number;
  livenessStatus: LivenessStatus;
  /**
   * Prototype/heuristic PAD indicators must always be labelled as non-certified.
   */
  presentationAttackNote?: string;
  failureReason?: string;
  isSynthetic: boolean;
}

export interface BehaviouralBaselineSummary {
  customerId: string;
  sessionCount30d: number;
  avgFormCompletionSeconds: number;
  profileModifications30d: number;
  driftDetected: boolean;
  anomalyIndicators: RiskIndicator[];
  lastAnalyzedAt: string;
  isSynthetic: boolean;
}

export interface AccountTakeoverAssessment {
  customerId: string;
  corroboratedRiskLevel: RiskLevel;
  signalCount: number;
  /**
   * Multi-signal evidence; ATO must never be flagged from a single new device or IP alone.
   */
  supportingEvidence: string[];
  requiresEscalation: boolean;
  evaluatedAt: string;
  isSynthetic: boolean;
}

/**
 * Shared read-model contract exposed by Person 3 for Person 4 (Fraud Intelligence)
 * and RiskPulse cross-module handoffs. Extends Person 1's CustomerIntelligenceContract.
 */
export interface CustomerIntelligenceSignalSummary
  extends CustomerIntelligenceContract {
  customerId: string;
  customerName?: string;
  accountStatus?: AccountStatus;
  riskLevel: RiskLevel;
  riskScore: number;
  onboardingStatus: OnboardingVerificationStatus;
  faceVerificationStatus: BiometricCheckStatus;
  livenessCheckStatus: LivenessStatus;
  deviceTrustLevel: DeviceTrustLevel;
  registeredDeviceCount: number;
  digitalSignatureVerified: boolean;
  behaviouralRiskSignals: string[];
  atoSignals: string[];
  corroboratedAtoRisk: boolean;
  explainableIndicators: RiskIndicator[];
  lastEvaluatedAt: string;
  isSynthetic: boolean;
}

export interface ProposedEndpointSpec {
  id: string;
  domain: "customer" | "device" | "signature" | "biometric" | "behaviour" | "summary";
  method: "GET" | "POST" | "PATCH";
  path: string;
  purpose: string;
  requestSummary: string;
  responseSummary: string;
  status: "proposed_awaiting_person_2";
}
