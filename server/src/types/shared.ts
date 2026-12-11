// ============================================================================
// RiskPulse Shared TypeScript Contracts
// Safe to import or copy across backend, ML/scoring modules, and frontend.
// ============================================================================

export enum Role {
  ADMIN = 'ADMIN',
  INVESTIGATOR = 'INVESTIGATOR',
  ANALYST = 'ANALYST',
}

export enum KycStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
  FLAGGED = 'FLAGGED',
}

export enum RiskLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum TransactionStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  FLAGGED = 'FLAGGED',
  BLOCKED = 'BLOCKED',
  FAILED = 'FAILED',
}

export enum AlertStatus {
  OPEN = 'OPEN',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  INVESTIGATING = 'INVESTIGATING',
  RESOLVED = 'RESOLVED',
  FALSE_POSITIVE = 'FALSE_POSITIVE',
}

export enum CaseStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  ESCALATED = 'ESCALATED',
  CLOSED_CONFIRMED_FRAUD = 'CLOSED_CONFIRMED_FRAUD',
  CLOSED_FALSE_POSITIVE = 'CLOSED_FALSE_POSITIVE',
}

// ============================================================================
// API Response Envelopes
// ============================================================================

export interface ApiSuccessResponse<T = unknown> {
  success: true;
  message?: string;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors?: unknown;
}

export type ApiResponse<T = unknown> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface HealthCheckData {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  database: 'connected' | 'disconnected';
  timestamp: string;
}

// ============================================================================
// Entity Interfaces (16 Core Entities)
// ============================================================================

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  role: Role;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AuthResponseData {
  token: string;
  user: UserDTO;
}

export interface CustomerDTO {
  id: string;
  externalId: string;
  fullName: string;
  email: string;
  phone: string;
  kycStatus: KycStatus;
  riskScore: number;
  riskLevel: RiskLevel;
  isFlagged: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CustomerProfileDTO {
  id: string;
  customerId: string;
  address: string | null;
  city: string | null;
  country: string | null;
  occupation: string | null;
  expectedMonthlyVolume: number;
  averageTransactionAmount: number;
  preferredCurrency: string;
  lastProfileChangeAt: string | Date | null;
  updatedAt: string | Date;
}

export interface BeneficiaryDTO {
  id: string;
  customerId: string;
  name: string;
  accountNumber: string;
  bankCode: string;
  relationship: string | null;
  isVerified: boolean;
  addedAt: string | Date;
}

export interface TransactionDTO {
  id: string;
  customerId: string;
  beneficiaryId: string | null;
  deviceId: string | null;
  amount: number;
  currency: string;
  channel: string;
  status: TransactionStatus;
  ipAddress: string | null;
  location: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  riskScore: number | null;
  riskLevel: RiskLevel | null;
  timestamp: string | Date;
}

export interface DeviceDTO {
  id: string;
  customerId: string;
  fingerprintHash: string;
  deviceName: string | null;
  os: string | null;
  browser: string | null;
  isTrusted: boolean;
  firstSeenAt: string | Date;
  lastSeenAt: string | Date;
}

export interface DeviceSignatureDTO {
  id: string;
  deviceId: string;
  publicKey: string;
  algorithm: string;
  isActive: boolean;
  registeredAt: string | Date;
  revokedAt: string | Date | null;
}

export interface CustomerSessionDTO {
  id: string;
  customerId: string;
  deviceId: string | null;
  tokenHash: string;
  ipAddress: string | null;
  userAgent: string | null;
  location: string | null;
  startedAt: string | Date;
  expiresAt: string | Date;
  isActive: boolean;
}

export interface BehaviourEventDTO {
  id: string;
  customerId: string;
  sessionId: string | null;
  deviceId: string | null;
  eventType: string;
  actionCategory: string;
  durationMs: number | null;
  metadata: Record<string, unknown> | null;
  timestamp: string | Date;
}

export interface RiskAssessmentDTO {
  id: string;
  customerId: string;
  transactionId: string | null;
  riskScore: number;
  riskLevel: RiskLevel;
  triggeredSignals: Record<string, unknown> | unknown[];
  explanations: Record<string, unknown> | unknown[];
  modelUsed: string;
  supportingEventIds: string[];
  createdAt: string | Date;
}

export interface FraudAlertDTO {
  id: string;
  customerId: string;
  riskAssessmentId: string | null;
  transactionId: string | null;
  title: string;
  description: string;
  riskScore: number;
  riskLevel: RiskLevel;
  status: AlertStatus;
  acknowledgedById: string | null;
  resolvedById: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AccountRelationshipDTO {
  id: string;
  sourceCustomerId: string;
  targetCustomerId: string;
  relationshipType: string;
  sharedAttribute: string;
  confidenceScore: number;
  detectedAt: string | Date;
}

export interface InvestigationCaseDTO {
  id: string;
  caseNumber: string;
  customerId: string;
  assignedToId: string | null;
  title: string;
  summary: string;
  status: CaseStatus;
  priority: RiskLevel;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface InvestigationNoteDTO {
  id: string;
  caseId: string;
  authorId: string;
  content: string;
  createdAt: string | Date;
}

export interface InvestigatorFeedbackDTO {
  id: string;
  caseId: string | null;
  alertId: string | null;
  investigatorId: string;
  isTruePositive: boolean;
  reason: string;
  createdAt: string | Date;
}

export interface AuditLogDTO {
  id: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string | Date;
}

// ============================================================================
// Phase 2 Request & Response Contracts
// ============================================================================

export interface CreateCustomerRequest {
  externalId: string;
  fullName: string;
  email: string;
  phone: string;
  kycStatus?: KycStatus;
  profile?: {
    address?: string;
    city?: string;
    country?: string;
    occupation?: string;
    expectedMonthlyVolume?: number;
    averageTransactionAmount?: number;
    preferredCurrency?: string;
  };
}

export interface RegisterDeviceRequest {
  customerId: string;
  fingerprintHash: string;
  deviceName?: string;
  os?: string;
  browser?: string;
  isTrusted?: boolean;
  publicKey?: string;
  algorithm?: string;
}

export interface VerifyDeviceRequest {
  deviceId: string;
  challenge: string;
  signatureBase64: string;
}

export interface VerifyDeviceResponseData {
  verified: boolean;
  deviceId: string;
  algorithm: string | null;
  reason?: string;
}

export interface RiskSignalDTO {
  code: string;
  category:
    | 'VELOCITY'
    | 'AMOUNT'
    | 'DEVICE'
    | 'IP_NETWORK'
    | 'LOCATION'
    | 'BEHAVIOUR'
    | 'PROFILE_CHANGE'
    | 'STATISTICAL';
  points: number;
  maxPoints: number;
  description: string;
  evidence: Record<string, unknown>;
}

export interface CreateTransactionRequest {
  customerId: string;
  beneficiaryId?: string;
  deviceId?: string;
  amount: number;
  currency?: string;
  channel: string;
  ipAddress?: string;
  location?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  timestamp?: string;
}

export interface TransactionEvaluationResponseData {
  transaction: TransactionDTO;
  riskAssessment: RiskAssessmentDTO;
  alert?: FraudAlertDTO;
}

export interface BehaviouralAnalysisResponseData {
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
    windowType: 'LATEST_SESSION' | 'RECENT_30_MIN';
    sessionId: string | null;
    eventCount: number;
    avgDurationMs: number | null;
    eventsPerMinute: number | null;
    actionCategoryDistribution: Record<string, number>;
  };
  deviationDetected: boolean;
  indicators: Array<{
    code: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    description: string;
    evidence: Record<string, unknown>;
  }>;
  supportingEventIds: string[];
}

// ============================================================================
// Phase 3 Contracts (Socket.IO, Alerts, Network Graph, Cases, Dashboard)
// ============================================================================

export interface SocketAlertEventPayload {
  event: 'alert:created' | 'alert:updated';
  timestamp: string;
  alert: FraudAlertDTO;
}

export interface ResolveAlertRequest {
  status: AlertStatus.RESOLVED | AlertStatus.FALSE_POSITIVE;
  resolutionNote?: string;
}

export interface NetworkNodeDTO {
  id: string;
  externalId: string;
  label: string;
  email: string;
  riskScore: number;
  riskLevel: RiskLevel;
  isFlagged: boolean;
  isRoot: boolean;
}

export interface NetworkEdgeDTO {
  id: string;
  source: string;
  target: string;
  relationshipType: string;
  sharedAttribute: string;
  confidenceScore: number;
  origin: 'STORED' | 'DYNAMIC';
  detectedAt: string;
}

export interface CustomerNetworkGraphDTO {
  rootCustomerId: string;
  nodes: NetworkNodeDTO[];
  edges: NetworkEdgeDTO[];
  metadata: {
    nodeCount: number;
    edgeCount: number;
    isStandaloneProofOfFraud: false;
    disclaimer: string;
  };
}

export interface CreateCaseRequest {
  customerId: string;
  title: string;
  summary: string;
  priority?: RiskLevel;
  assignedToId?: string;
}

export interface UpdateCaseRequest {
  status?: CaseStatus;
  priority?: RiskLevel;
  assignedToId?: string | null;
  summary?: string;
}

export interface AddCaseNoteRequest {
  content: string;
}

export interface AddCaseFeedbackRequest {
  isTruePositive: boolean;
  reason: string;
  alertId?: string;
}

export interface DashboardOverviewDTO {
  totalCustomers: number;
  flaggedCustomers: number;
  totalTransactions: number;
  flaggedOrBlockedTransactions: number;
  openAlerts: number;
  criticalAlerts: number;
  openCases: number;
  averageRiskScore: number;
}

export interface DashboardRiskDistributionDTO {
  customers: Record<RiskLevel, number>;
  assessments: Record<RiskLevel, number>;
}

export interface DashboardTransactionTrendPointDTO {
  bucket: string;
  totalCount: number;
  flaggedOrBlockedCount: number;
  totalAmount: number;
  flaggedOrBlockedAmount: number;
}

export interface DashboardTransactionTrendsDTO {
  days: number;
  granularity: 'hourly' | 'daily';
  series: DashboardTransactionTrendPointDTO[];
}
