export type RiskLevel = "low" | "medium" | "high" | "critical";

export type AccountStatus = "active" | "under_review" | "restricted" | "suspended";

export type AlertStatus = "unread" | "acknowledged" | "investigating" | "resolved";

export interface RiskIndicator {
  id: string;
  label: string;
  category: "behavioural" | "device" | "transaction" | "identity" | "network";
  severity: RiskLevel;
  description: string;
  weight?: number;
  ruleTriggered?: string;
  recommendedAction?: string;
  timestamp?: string;
  evidence?: Record<string, unknown>;
}

export interface CustomerActivityItem {
  id: string;
  timestamp: string;
  eventType: string;
  description: string;
  amount?: number;
  currency?: string;
  location?: string;
  flagged: boolean;
}

export interface CustomerSummary {
  id: string;
  name: string;
  email?: string;
  registeredAt: string;
  accountStatus: AccountStatus;
  riskScore: number;
  riskLevel: RiskLevel;
  deviceSummary: string;
  lastActivityAt: string;
  recentActivitySummary?: string;
  indicators?: RiskIndicator[];
  activities?: CustomerActivityItem[];
  isSynthetic?: boolean;
}

export interface AlertItem {
  id: string;
  title: string;
  description: string;
  severity: RiskLevel;
  riskScore?: number;
  status: AlertStatus;
  customerId?: string;
  customerName?: string;
  investigationId?: string;
  assignedToId?: string | null;
  assignedToName?: string | null;
  occurrenceCount?: number;
  escalatedAt?: string | null;
  convertedCaseId?: string | null;
  createdAt: string;
  sourceModule: "core" | "customer-intelligence" | "fraud-intelligence";
  indicators?: string[];
  isSynthetic?: boolean;
}

export interface DashboardKpiSummary {
  totalCustomersMonitored: number;
  totalTransactionsMonitored: number;
  suspiciousActivitiesDetected: number;
  criticalAndHighAlerts: number;
  overallRiskIndex: number;
  overallRiskLevel: RiskLevel;
  detectionModelNote: string;
}

export interface TransactionTrendPoint {
  date: string;
  totalTransactions: number;
  flaggedTransactions: number;
  highRiskCount: number;
}

export interface RiskDistributionPoint {
  level: RiskLevel;
  label: string;
  count: number;
  percentage: number;
}

export interface InvestigationActivityItem {
  id: string;
  caseId: string;
  title: string;
  customerId: string;
  customerName: string;
  assignee: string;
  status: "open" | "in_progress" | "escalated" | "closed";
  updatedAt: string;
  severity: RiskLevel;
  isSynthetic?: boolean;
}

export interface DashboardOverviewData {
  kpis: DashboardKpiSummary;
  transactionTrends: TransactionTrendPoint[];
  riskDistribution: RiskDistributionPoint[];
  recentAlerts: AlertItem[];
  recentInvestigations: InvestigationActivityItem[];
  detectionStats: {
    avgTriageMinutes: number;
    alertsResolved24h: number;
    escalatedCases: number;
    monitoredChannels: number;
  };
  isSynthetic: boolean;
}

export type ReportDateRange = "7d" | "30d" | "90d";

export interface ReportSummaryData {
  dateRange: ReportDateRange;
  generatedAt: string;
  summary: {
    totalEvaluatedTransactions: number;
    flaggedEvents: number;
    flaggedRatePercent: number;
    highRiskCustomers: number;
    openInvestigations: number;
  };
  transactionAnalysis: Array<{
    period: string;
    volume: number;
    flagged: number;
    falsePositiveCleared: number;
  }>;
  suspiciousTrends: Array<{
    period: string;
    accountTakeoverSignals: number;
    velocityAnomalies: number;
    deviceMismatches: number;
  }>;
  riskDistribution: RiskDistributionPoint[];
  customerRiskRows: Array<{
    customerId: string;
    customerName: string;
    riskScore: number;
    riskLevel: RiskLevel;
    flaggedEvents: number;
    accountStatus: AccountStatus;
    topSignal: string;
  }>;
  isSynthetic: boolean;
}

export type ThemePreference = "light" | "dark" | "system";
export type TableDensityPreference = "comfortable" | "compact";
export type AutoRefreshIntervalSeconds = 0 | 15 | 30 | 60 | 300;

export interface UserNotificationPreferences {
  criticalAlerts: boolean;
  highAlerts: boolean;
  mediumAlerts: boolean;
  lowAlerts: boolean;
  emailDigest: boolean;
  realtimeBrowserBanner: boolean;
}

export interface UserAppPreferences {
  theme: ThemePreference;
  tableDensity: TableDensityPreference;
  autoRefreshSeconds: AutoRefreshIntervalSeconds;
  showSyntheticBadges: boolean;
}
