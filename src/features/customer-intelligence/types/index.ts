import type { CustomerIntelligenceContract } from "@/types/integrations";
import type { AccountStatus, RiskIndicator, RiskLevel } from "@/types/risk";

/**
 * Navigation tabs inside the Customer Intelligence workspace.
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
 */
export interface BrowserCapabilityReport {
  checkedOnClient: boolean;
  isSecureContext: boolean;
  webCryptoAvailable: boolean;
  mediaDevicesAvailable: boolean;
  indexedDbAvailable: boolean;
  nativeFaceDetectorAvailable: boolean;
}

export type OnboardingVerificationStatus =
  | "not_started"
  | "pending_documents"
  | "under_review"
  | "verified"
  | "flagged";

export type IdentityDocumentType =
  | "passport"
  | "national_id"
  | "drivers_license";

export type CustomerAccountType =
  | "checking"
  | "savings"
  | "business_basic"
  | "wealth";

export type MonthlyVolumeTier = "under_5k" | "5k_to_25k" | "25k_to_100k" | "over_100k";

export interface CustomerOnboardingInput {
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  country: string;
  accountType: CustomerAccountType;
  monthlyVolumeTier: MonthlyVolumeTier;
  documentType: IdentityDocumentType;
  documentFileName: string;
  documentMimeType: string;
  documentFileSizeBytes: number;
  documentDigestSha256: string;
  formDurationSeconds: number;
}

export interface OnboardingProgressStep {
  id: string;
  label: string;
  completed: boolean;
  status: "done" | "current" | "warning" | "pending";
}

export interface OnboardingRecord {
  customerId: string;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth?: string;
  country?: string;
  accountType: CustomerAccountType;
  monthlyVolumeTier: MonthlyVolumeTier;
  accountStatus: AccountStatus;
  documentType?: IdentityDocumentType;
  documentFileName?: string;
  documentMimeType?: string;
  documentFileSizeBytes?: number;
  documentDigestSha256?: string;
  verificationStatus: OnboardingVerificationStatus;
  completionPercent: number;
  progressSteps: OnboardingProgressStep[];
  suspiciousIndicators: RiskIndicator[];
  formDurationSeconds?: number;
  updatedAt: string;
  isSynthetic: boolean;
}

export interface CustomerProfileUpdateInput {
  fullName: string;
  email: string;
  phone: string;
  accountStatus: AccountStatus;
  verificationStatus: OnboardingVerificationStatus;
}

export type DeviceTrustLevel =
  | "unknown"
  | "new"
  | "recognized"
  | "cryptographic_bound"
  | "anomalous";

export interface PermittedDeviceMetadata {
  deviceReference: string;
  platformSummary: string;
  browserFamily: string;
  viewportClass: "mobile" | "tablet" | "desktop";
  timezone: string;
  language: string;
  concurrencyBucket: "low" | "standard" | "high";
  isSecureContext: boolean;
  collectedAt: string;
}

export interface DeviceActivityEvent {
  id: string;
  deviceId: string;
  timestamp: string;
  action:
    | "DEVICE_REGISTERED"
    | "NEW_DEVICE_OBSERVED"
    | "KEY_BOUND"
    | "CHALLENGE_SIGNED"
    | "CHALLENGE_VERIFIED"
    | "CHALLENGE_REJECTED"
    | "POSTURE_ALERT";
  detail: string;
  flagged: boolean;
}

export interface DeviceRecord {
  deviceId: string;
  customerId: string;
  deviceReference: string;
  platformSummary: string;
  browserFamily: string;
  viewportClass?: "mobile" | "tablet" | "desktop";
  timezone: string;
  language?: string;
  trustLevel: DeviceTrustLevel;
  cryptographicKeyId?: string;
  publicKeyFingerprintSha256?: string;
  firstSeenAt: string;
  lastSeenAt: string;
  isNewDevice: boolean;
  unusualReasons: string[];
  activityHistory: DeviceActivityEvent[];
  isSynthetic: boolean;
}

export interface KeyPairMetadata {
  keyId: string;
  customerId: string;
  deviceId: string;
  algorithm: "ECDSA-P256";
  privateKeyExtractable: boolean;
  storageBackend: "indexeddb" | "memory_only";
  publicKeySpkiBase64: string;
  publicKeyFingerprintSha256: string;
  createdAt: string;
  registeredWithAdapter: boolean;
}

export interface DigitalSignatureChallenge {
  challengeId: string;
  customerId: string;
  deviceId: string;
  keyId: string;
  nonce: string;
  canonicalPayload: string;
  issuedAt: string;
  expiresAt: string;
  consumed: boolean;
  isSynthetic: boolean;
}

export interface DigitalSignatureVerificationResult {
  verified: boolean;
  keyId: string;
  challengeId: string;
  algorithm: "ECDSA-P256-SHA256";
  verificationMode: "server_verified" | "local_cryptographic_adapter";
  verifiedAt: string;
  rejectionReason?: string;
  /**
   * Explicitly states security scope: a signature proves key possession,
   * never human identity on its own.
   */
  assuranceNote: string;
  isSynthetic: boolean;
}

export type BiometricCheckStatus =
  | "not_started"
  | "consent_required"
  | "face_detected_only"
  | "verified"
  | "manual_fallback"
  | "failed";

export type LivenessStatus =
  | "not_started"
  | "passed_heuristic"
  | "failed"
  | "unsupported";

export type LivenessChallengeType =
  | "head_movement"
  | "blink_or_expression"
  | "continuity_hold";

export type CameraPermissionState =
  | "idle"
  | "requesting"
  | "granted"
  | "denied"
  | "no_camera"
  | "unsupported"
  | "error";

export interface FaceDetectionResult {
  faceDetected: boolean;
  faceCount: number;
  detectorEngine: "native_face_detector" | "heuristic_canvas_presence";
  presenceConfidence: number;
  summary: string;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  capturedAt: string;
}

export interface ReferenceComparisonResult {
  status: "blocked_no_model" | "manual_approved" | "manual_rejected";
  modelAvailable: boolean;
  confidence: number | null;
  reviewerName?: string;
  reviewerNotes?: string;
  explanation: string;
  evaluatedAt: string;
}

export interface LivenessCheckResult {
  status: LivenessStatus;
  challengeType: LivenessChallengeType;
  framesAnalyzed: number;
  continuityScore: number;
  motionScore: number;
  presentationAttackHeuristic: "pass_prototype" | "static_suspect" | "not_evaluated";
  isPrototypeHeuristic: true;
  failureReason?: string;
  limitationNote: string;
  evaluatedAt: string;
}

export interface BiometricVerificationSummary {
  customerId: string;
  consentGranted: boolean;
  consentGrantedAt?: string;
  faceDetectionStatus: BiometricCheckStatus;
  faceMatchStatus: BiometricCheckStatus;
  matchConfidence: number | null;
  detectorEngineLabel?: string;
  livenessStatus: LivenessStatus;
  presentationAttackNote: string;
  failureReason?: string;
  manualFallbackNotes?: string;
  isSynthetic: boolean;
}

export type BehaviouralEventType =
  | "SESSION_START"
  | "SECTION_NAVIGATION"
  | "ONBOARDING_STARTED"
  | "ONBOARDING_SUBMITTED"
  | "PROFILE_MODIFIED"
  | "DEVICE_REGISTERED"
  | "SIGNATURE_CHALLENGE"
  | "BIOMETRIC_CHECK"
  | "RAPID_ACTION_BURST";

export interface SanitizedBehaviourEvent {
  id: string;
  customerId: string;
  sessionId: string;
  eventType: BehaviouralEventType;
  timestamp: string;
  targetSection: string;
  durationMs?: number;
  /**
   * Strictly sanitized structural flags only. Never stores keystrokes, passwords, or PII text.
   */
  metadataSummary: Record<string, string | number | boolean>;
}

export interface BehaviouralBaselineSummary {
  customerId: string;
  baselineAvgFormSeconds: number;
  currentFormSeconds: number;
  baselineSessionFrequency24h: number;
  currentSessionFrequency24h: number;
  baselineProfileModsPerSession: number;
  currentProfileModsInSession: number;
  sessionCount30d: number;
  driftDetected: boolean;
  driftScore: number;
  anomalyIndicators: RiskIndicator[];
  timeline: SanitizedBehaviourEvent[];
  lastAnalyzedAt: string;
  isSynthetic: boolean;
}

export type AtoClassification =
  | "normal"
  | "single_signal_informational"
  | "elevated_review"
  | "possible_account_takeover";

export interface AtoSignalEvidence {
  id: string;
  signalKey:
    | "new_device"
    | "unusual_device_posture"
    | "unverified_signature"
    | "unusual_login_activity"
    | "rapid_profile_changes"
    | "behavioural_drift"
    | "biometric_liveness_failure";
  label: string;
  active: boolean;
  weight: number;
  severity: RiskLevel;
  evidenceDetail: string;
}

export interface AccountTakeoverAssessment {
  customerId: string;
  classification: AtoClassification;
  corroboratedRiskLevel: RiskLevel;
  riskScore: number;
  activeSignalCount: number;
  independentCategoryCount: number;
  /**
   * Multi-signal evidence; ATO must never be flagged from a single new device or IP alone.
   */
  evidenceItems: AtoSignalEvidence[];
  supportingEvidence: string[];
  requiresEscalation: boolean;
  policyNote: string;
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
