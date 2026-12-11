export type SimpleRiskTier = "Low" | "Medium" | "High";

export type VerificationBadgeStatus =
  | "Verified"
  | "Failed"
  | "Pending"
  | "Review required"
  | "Not available";

export type SignatureVerificationStatus =
  | "Verified"
  | "Failed"
  | "Not registered"
  | "Not available";

export type CustomerIntelligenceTabId =
  | "overview"
  | "identity"
  | "devices"
  | "behaviour"
  | "risk";

export interface BackendCustomerProfile {
  id: string;
  customerId: string;
  address: string | null;
  city: string | null;
  country: string | null;
  occupation: string | null;
  expectedMonthlyVolume: number;
  averageTransactionAmount: number;
  preferredCurrency: string;
  lastProfileChangeAt: string | null;
  updatedAt: string;
}

export interface BackendBeneficiary {
  id: string;
  customerId: string;
  name: string;
  accountNumber: string;
  bankCode: string;
  relationship: string | null;
  isVerified: boolean;
  addedAt: string;
}

export interface BackendDeviceSignature {
  id: string;
  deviceId: string;
  publicKey: string;
  algorithm: string;
  isActive: boolean;
  registeredAt: string;
  revokedAt: string | null;
}

export interface BackendDevice {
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

export interface DeviceActivitySummary {
  deviceId: string;
  customersSeen: Array<{
    id: string;
    externalId: string;
    fullName: string;
    email: string;
  }>;
  isSharedDevice: boolean;
  transactionCount: number;
  sessionCount: number;
}

export interface TriggeredSignalItem {
  code: string;
  category: string;
  points: number;
  maxPoints?: number;
  description: string;
  evidence?: Record<string, unknown>;
}

export interface BackendRiskAssessment {
  id: string;
  customerId: string;
  transactionId: string | null;
  riskScore: number;
  riskLevel: string;
  triggeredSignals: TriggeredSignalItem[] | unknown;
  explanations: string[] | unknown;
  modelUsed: string;
  supportingEventIds: string[];
  createdAt: string;
}

export interface BackendTransaction {
  id: string;
  customerId: string;
  beneficiaryId: string | null;
  deviceId: string | null;
  amount: number;
  currency: string;
  channel: string;
  status: string;
  ipAddress: string | null;
  location: string | null;
  country: string | null;
  riskScore: number | null;
  riskLevel: string | null;
  timestamp: string;
}

export interface BackendFraudAlert {
  id: string;
  customerId: string;
  riskAssessmentId: string | null;
  transactionId: string | null;
  title: string;
  description: string;
  riskScore: number;
  riskLevel: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackendBehaviourEvent {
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

export interface BackendBehaviourAnalysis {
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
    windowType: "LATEST_SESSION" | "RECENT_30_MIN";
    sessionId: string | null;
    eventCount: number;
    avgDurationMs: number | null;
    eventsPerMinute: number | null;
    actionCategoryDistribution: Record<string, number>;
  };
  deviationDetected: boolean;
  indicators: Array<{
    code: string;
    severity: "LOW" | "MEDIUM" | "HIGH";
    description: string;
    evidence: Record<string, unknown>;
  }>;
  supportingEventIds: string[];
}

export interface BackendActivityTimelineItem {
  type: "TRANSACTION" | "SESSION" | "BEHAVIOUR_EVENT" | "FRAUD_ALERT";
  id: string;
  timestamp: string;
  summary: string;
  data: Record<string, unknown>;
}

export interface CustomerVerificationDetails {
  captureMode?: "LIVE_CAMERA" | "UPLOADED_PHOTO" | "ENROLLMENT" | string;
  failedChecks?: string[];
  inconclusiveChecks?: string[];
  lightingNotes?: string | null;
  occlusionNotes?: string | null;
  passiveCueNotes?: string | null;
  disclaimer?: string | null;
  modelUsed?: string | null;
  evaluatedAt?: string | null;
}

export interface CustomerListItem {
  id: string;
  externalId: string;
  fullName: string;
  email: string;
  phone: string;
  kycStatus: string;
  hasReferenceFace?: boolean;
  faceDetectionStatus?: string;
  faceMatchStatus?: string;
  faceMatchScore?: number | null;
  livenessStatus?: string;
  verificationSummary?: string | null;
  lastVerifiedAt?: string | null;
  riskScore: number;
  riskLevel: string;
  isFlagged: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerFullRecord extends CustomerListItem {
  referenceFaceImage?: string | null;
  verificationDetailsJson?: CustomerVerificationDetails | null;
  profile: BackendCustomerProfile | null;
  devices: BackendDevice[];
  beneficiaries: BackendBeneficiary[];
  riskAssessments: BackendRiskAssessment[];
}

export interface CustomerIntelligenceBundle {
  customer: CustomerFullRecord;
  devices: BackendDevice[];
  deviceActivities: Record<string, DeviceActivitySummary>;
  transactions: BackendTransaction[];
  alerts: BackendFraudAlert[];
  riskAssessments: BackendRiskAssessment[];
  behaviourEvents: BackendBehaviourEvent[];
  behaviourAnalysis: BackendBehaviourAnalysis;
  timeline: BackendActivityTimelineItem[];
}

export interface ImportantFinding {
  id: string;
  title: string;
  explanation: string;
  timestamp: string;
  severity: "Low" | "Medium" | "High";
  source: "Alert" | "Identity" | "Device" | "Profile" | "Behaviour";
}
