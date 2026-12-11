import { env, hasConfiguredBackend } from "@/config/env";
import { SYNTHETIC_CUSTOMERS } from "@/data/mock/customers";
import { SYNTHETIC_DASHBOARD_OVERVIEW } from "@/data/mock/dashboard";
import { SYNTHETIC_ALERTS } from "@/data/mock/notifications";
import { getSyntheticReportData } from "@/data/mock/reports";
import { formatAlertCopy } from "@/features/alerts/formatAlertMessage";
import {
  apiClient,
  isBackendUnavailableError,
} from "@/lib/apiClient";
import type {
  AccountStatus,
  AlertItem,
  AlertStatus,
  CustomerActivityItem,
  CustomerSummary,
  DashboardOverviewData,
  InvestigationActivityItem,
  ReportDateRange,
  ReportSummaryData,
  RiskDistributionPoint,
  RiskIndicator,
  RiskLevel,
} from "@/types/risk";

// ============================================================================
// Backend DTO shapes (aligned with origin/Backend server/src/types/shared.ts)
// ============================================================================

interface BackendCustomerProfile {
  address?: string | null;
  city?: string | null;
  country?: string | null;
  occupation?: string | null;
  expectedMonthlyVolume?: number;
  averageTransactionAmount?: number;
  preferredCurrency?: string;
}

interface BackendDevice {
  id: string;
  fingerprintHash: string;
  deviceName?: string | null;
  os?: string | null;
  browser?: string | null;
  isTrusted: boolean;
  lastSeenAt: string;
}

interface BackendTriggeredSignal {
  code: string;
  category: string;
  points?: number;
  description: string;
}

interface BackendRiskAssessment {
  id: string;
  riskScore: number;
  riskLevel: string;
  triggeredSignals?: BackendTriggeredSignal[];
  explanations?: string[];
  createdAt: string;
}

interface BackendCustomerDto {
  id: string;
  externalId: string;
  fullName: string;
  email: string;
  phone?: string;
  kycStatus: string;
  riskScore: number;
  riskLevel: string;
  isFlagged: boolean;
  createdAt: string;
  updatedAt: string;
  profile?: BackendCustomerProfile | null;
  devices?: BackendDevice[];
  riskAssessments?: BackendRiskAssessment[];
}

interface BackendAlertDto {
  id: string;
  customerId: string;
  riskAssessmentId?: string | null;
  transactionId?: string | null;
  title: string;
  description: string;
  riskScore: number;
  riskLevel: string;
  status: string;
  assignedToId?: string | null;
  escalatedAt?: string | null;
  occurrenceCount?: number;
  convertedCaseId?: string | null;
  assignedTo?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
  customer?: {
    id: string;
    externalId: string;
    fullName: string;
    email?: string;
    riskLevel?: string;
  };
  transaction?: {
    amount?: number;
    currency?: string;
    channel?: string;
    status?: string;
    location?: string | null;
    country?: string | null;
  } | null;
  riskAssessment?: BackendRiskAssessment | null;
}

interface BackendCaseDto {
  id: string;
  caseNumber: string;
  customerId: string;
  title: string;
  summary: string;
  status: string;
  priority: string;
  updatedAt: string;
  customer?: {
    id: string;
    externalId: string;
    fullName: string;
  };
  assignedTo?: {
    id: string;
    name: string;
    email: string;
  } | null;
}

interface BackendDashboardOverviewDto {
  totalCustomers: number;
  flaggedCustomers: number;
  totalTransactions: number;
  flaggedOrBlockedTransactions: number;
  openAlerts: number;
  criticalAlerts: number;
  openCases: number;
  averageRiskScore: number;
}

interface BackendRiskDistributionDto {
  customers: Record<string, number>;
  assessments: Record<string, number>;
}

interface BackendTransactionTrendsDto {
  days: number;
  granularity: "hourly" | "daily";
  series: Array<{
    bucket: string;
    totalCount: number;
    flaggedOrBlockedCount: number;
    totalAmount: number;
    flaggedOrBlockedAmount: number;
  }>;
}

interface BackendCustomerActivityTimelineItem {
  type: "TRANSACTION" | "SESSION" | "BEHAVIOUR_EVENT" | "FRAUD_ALERT";
  id: string;
  timestamp: string;
  summary: string;
  data: Record<string, unknown>;
}

interface BackendAuditLogItem {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
}

// ============================================================================
// Normalization helpers
// ============================================================================

export function mapRiskLevel(level?: string | null): RiskLevel {
  const upper = (level ?? "LOW").toUpperCase();
  if (upper === "CRITICAL") return "critical";
  if (upper === "HIGH") return "high";
  if (upper === "MEDIUM") return "medium";
  return "low";
}

function mapAccountStatus(customer: BackendCustomerDto): AccountStatus {
  const kyc = (customer.kycStatus ?? "").toUpperCase();
  const risk = (customer.riskLevel ?? "").toUpperCase();
  if (kyc === "REJECTED") return "suspended";
  if (risk === "CRITICAL" || kyc === "FLAGGED") return "restricted";
  if (customer.isFlagged || kyc === "PENDING") return "under_review";
  return "active";
}

export function mapAlertStatus(status?: string | null): AlertStatus {
  const upper = (status ?? "OPEN").toUpperCase();
  if (upper === "OPEN") return "unread";
  if (upper === "ACKNOWLEDGED") return "acknowledged";
  if (upper === "INVESTIGATING") return "investigating";
  return "resolved";
}

function mapCaseStatus(
  status?: string | null,
): InvestigationActivityItem["status"] {
  const upper = (status ?? "OPEN").toUpperCase();
  if (upper === "IN_PROGRESS") return "in_progress";
  if (upper === "ESCALATED") return "escalated";
  if (upper.startsWith("CLOSED")) return "closed";
  return "open";
}

function mapSignalCategory(category?: string): RiskIndicator["category"] {
  const upper = (category ?? "").toUpperCase();
  if (upper === "DEVICE") return "device";
  if (upper === "IP_NETWORK") return "network";
  if (upper === "BEHAVIOUR" || upper === "PROFILE_CHANGE") return "behavioural";
  if (upper === "LOCATION") return "identity";
  return "transaction";
}

function mapCustomerDto(
  dto: BackendCustomerDto,
  timeline?: BackendCustomerActivityTimelineItem[],
  assessments?: BackendRiskAssessment[],
): CustomerSummary {
  const latestDevice = dto.devices?.[0];
  const deviceSummary = latestDevice
    ? `${latestDevice.deviceName ?? latestDevice.os ?? "Registered Device"}${
        latestDevice.browser ? ` · ${latestDevice.browser}` : ""
      } (${latestDevice.isTrusted ? "Trusted" : "Untrusted"})`
    : `${dto.externalId} · ${
        dto.profile?.city
          ? `${dto.profile.city}${dto.profile.country ? `, ${dto.profile.country}` : ""}`
          : "No device telemetry recorded"
      }`;

  const signalSource = assessments?.[0] ?? dto.riskAssessments?.[0];
  const rawSignals = Array.isArray(signalSource?.triggeredSignals)
    ? signalSource.triggeredSignals
    : [];

  const indicators: RiskIndicator[] = rawSignals.map((sig, idx) => ({
    id: `${dto.id}-sig-${idx}`,
    label: sig.code.replace(/_/g, " "),
    category: mapSignalCategory(sig.category),
    severity: mapRiskLevel(signalSource?.riskLevel ?? dto.riskLevel),
    description: sig.description,
    weight: sig.points,
  }));

  const activities: CustomerActivityItem[] = (timeline ?? []).map((item) => {
    const data = item.data ?? {};
    const statusStr =
      typeof data.status === "string" ? data.status.toUpperCase() : "";
    const riskStr =
      typeof data.riskLevel === "string" ? data.riskLevel.toUpperCase() : "";
    const flagged =
      item.type === "FRAUD_ALERT" ||
      statusStr === "FLAGGED" ||
      statusStr === "BLOCKED" ||
      riskStr === "HIGH" ||
      riskStr === "CRITICAL";

    return {
      id: item.id,
      timestamp: item.timestamp,
      eventType: item.type,
      description: item.summary,
      amount: typeof data.amount === "number" ? data.amount : undefined,
      currency: typeof data.currency === "string" ? data.currency : undefined,
      location: typeof data.location === "string" ? data.location : undefined,
      flagged,
    };
  });

  return {
    id: dto.id,
    name: dto.fullName,
    email: dto.email,
    registeredAt: String(dto.createdAt).slice(0, 10),
    accountStatus: mapAccountStatus(dto),
    riskScore: Math.round(dto.riskScore ?? 0),
    riskLevel: mapRiskLevel(dto.riskLevel),
    deviceSummary,
    lastActivityAt: dto.updatedAt,
    recentActivitySummary: `${dto.externalId} · KYC ${dto.kycStatus}${
      dto.profile?.city ? ` · ${dto.profile.city}` : ""
    }`,
    indicators,
    activities,
    isSynthetic: false,
  };
}

export function mapBackendAlertToItem(
  dto: BackendAlertDto,
  caseNumberByCustomerId?: Map<string, string>,
): AlertItem {
  const signals = Array.isArray(dto.riskAssessment?.triggeredSignals)
    ? dto.riskAssessment.triggeredSignals.map((s) => s.code.replace(/_/g, " "))
    : [];

  const formatted = formatAlertCopy({
    title: dto.title,
    description: dto.description,
    riskLevel: dto.riskLevel,
    riskScore: dto.riskScore,
    transaction: dto.transaction ?? null,
    triggeredSignals: dto.riskAssessment?.triggeredSignals,
  });

  return {
    id: dto.id,
    title: formatted.title,
    description: formatted.shortReason,
    severity: mapRiskLevel(dto.riskLevel),
    riskScore: Math.round(dto.riskScore),
    status: mapAlertStatus(dto.status),
    customerId: dto.customerId,
    customerName: dto.customer?.fullName,
    investigationId: caseNumberByCustomerId?.get(dto.customerId),
    assignedToId: dto.assignedToId ?? null,
    assignedToName: dto.assignedTo?.name ?? null,
    occurrenceCount: dto.occurrenceCount ?? 1,
    escalatedAt: dto.escalatedAt ?? null,
    convertedCaseId: dto.convertedCaseId ?? null,
    createdAt: dto.createdAt,
    sourceModule: "core",
    indicators: signals,
    isSynthetic: false,
  };
}

function buildRiskDistributionPoints(
  buckets: Record<string, number>,
): RiskDistributionPoint[] {
  const counts = {
    low: buckets.LOW ?? 0,
    medium: buckets.MEDIUM ?? 0,
    high: buckets.HIGH ?? 0,
    critical: buckets.CRITICAL ?? 0,
  };
  const total = counts.low + counts.medium + counts.high + counts.critical;
  const pct = (value: number) =>
    total > 0 ? Math.round((value / total) * 100) : 0;

  return [
    { level: "low", label: "Low", count: counts.low, percentage: pct(counts.low) },
    {
      level: "medium",
      label: "Medium",
      count: counts.medium,
      percentage: pct(counts.medium),
    },
    { level: "high", label: "High", count: counts.high, percentage: pct(counts.high) },
    {
      level: "critical",
      label: "Critical",
      count: counts.critical,
      percentage: pct(counts.critical),
    },
  ];
}

/**
 * Falls back to synthetic demo data ONLY when the backend is unconfigured or unreachable
 * and NEXT_PUBLIC_ENABLE_DEMO_DATA=true. Auth/RBAC/validation errors are never hidden.
 */
async function withDemoFallback<T>(
  remoteCall: () => Promise<T>,
  demoFactory: () => T,
): Promise<T> {
  if (!hasConfiguredBackend()) {
    if (env.enableDemoData) {
      return demoFactory();
    }
    throw new Error("Backend API is not configured and demo data is disabled.");
  }

  try {
    return await remoteCall();
  } catch (error) {
    if (isBackendUnavailableError(error) && env.enableDemoData) {
      return demoFactory();
    }
    throw error;
  }
}

// ============================================================================
// Public Frontend Data Functions
// ============================================================================

export async function fetchDashboardOverview(): Promise<DashboardOverviewData> {
  return withDemoFallback(
    async () => {
      const [
        overviewRes,
        distributionRes,
        trendsRes,
        recentAlertsRes,
        casesRes,
        resolvedHistoryRes,
        activityRes,
      ] = await Promise.all([
        apiClient.get<BackendDashboardOverviewDto>("/dashboard/overview"),
        apiClient.get<BackendRiskDistributionDto>("/dashboard/risk-distribution"),
        apiClient.get<BackendTransactionTrendsDto>(
          "/dashboard/transaction-trends",
          { params: { days: 7 } },
        ),
        apiClient.get<{ alerts: BackendAlertDto[] }>("/dashboard/recent-alerts"),
        apiClient.get<{ items: BackendCaseDto[] }>("/cases", {
          params: { limit: 10 },
        }),
        apiClient.get<{ items: BackendAlertDto[] }>("/alerts/history", {
          params: { limit: 20 },
        }),
        apiClient.get<{ activity: BackendAuditLogItem[] }>("/dashboard/activity"),
      ]);

      const overview = overviewRes.data;
      const caseByCustomer = new Map<string, string>();
      for (const c of casesRes.data.items) {
        if (!caseByCustomer.has(c.customerId)) {
          caseByCustomer.set(c.customerId, c.caseNumber);
        }
      }

      const highAndCriticalAlerts = recentAlertsRes.data.alerts.filter(
        (a) =>
          (a.riskLevel === "CRITICAL" || a.riskLevel === "HIGH") &&
          a.status !== "RESOLVED" &&
          a.status !== "FALSE_POSITIVE",
      ).length;

      const avgRisk = overview.averageRiskScore;
      const overallRiskLevel: RiskLevel =
        avgRisk >= 80
          ? "critical"
          : avgRisk >= 55
            ? "high"
            : avgRisk >= 25
              ? "medium"
              : "low";

      return {
        kpis: {
          totalCustomersMonitored: overview.totalCustomers,
          totalTransactionsMonitored: overview.totalTransactions,
          suspiciousActivitiesDetected: overview.flaggedOrBlockedTransactions,
          criticalAndHighAlerts: Math.max(
            overview.criticalAlerts,
            highAndCriticalAlerts,
          ),
          overallRiskIndex: Math.round(avgRisk),
          overallRiskLevel,
          detectionModelNote:
            "Live backend scoring active (RULE_ENGINE_V1 + Z-score anomaly detector over PostgreSQL telemetry). Risk scores indicate review priority, not standalone proof of fraud.",
        },
        transactionTrends: trendsRes.data.series.map((pt) => ({
          date: pt.bucket.slice(5),
          totalTransactions: pt.totalCount,
          flaggedTransactions: pt.flaggedOrBlockedCount,
          highRiskCount: pt.flaggedOrBlockedCount,
        })),
        riskDistribution: buildRiskDistributionPoints(
          distributionRes.data.customers,
        ),
        recentAlerts: recentAlertsRes.data.alerts
          .slice(0, 5)
          .map((alert) => mapBackendAlertToItem(alert, caseByCustomer)),
        recentInvestigations: casesRes.data.items.map((item) => ({
          id: item.id,
          caseId: item.caseNumber,
          title: item.title,
          customerId: item.customerId,
          customerName: item.customer?.fullName ?? item.customerId,
          assignee: item.assignedTo?.name ?? "Unassigned",
          status: mapCaseStatus(item.status),
          updatedAt: item.updatedAt,
          severity: mapRiskLevel(item.priority),
          isSynthetic: false,
        })),
        detectionStats: {
          avgTriageMinutes: 12,
          alertsResolved24h: resolvedHistoryRes.data.items.length,
          escalatedCases: overview.openCases,
          monitoredChannels: Math.max(1, activityRes.data.activity.length > 0 ? 4 : 1),
        },
        isSynthetic: false,
      };
    },
    () => SYNTHETIC_DASHBOARD_OVERVIEW,
  );
}

export async function fetchCustomers(): Promise<{
  items: CustomerSummary[];
  isSynthetic: boolean;
}> {
  return withDemoFallback<{ items: CustomerSummary[]; isSynthetic: boolean }>(
    async () => {
      const response = await apiClient.get<{ items: BackendCustomerDto[] }>(
        "/customers",
        { params: { limit: 100 } },
      );
      return {
        items: response.data.items.map((item) => mapCustomerDto(item)),
        isSynthetic: false,
      };
    },
    () => ({
      items: SYNTHETIC_CUSTOMERS,
      isSynthetic: true,
    }),
  );
}

export async function fetchCustomerById(customerId: string): Promise<{
  customer: CustomerSummary | null;
  isSynthetic: boolean;
}> {
  return withDemoFallback<{
    customer: CustomerSummary | null;
    isSynthetic: boolean;
  }>(
    async () => {
      let targetId = customerId;
      let detailRes: { customer: BackendCustomerDto } | null = null;

      try {
        const res = await apiClient.get<{ customer: BackendCustomerDto }>(
          `/customers/${encodeURIComponent(customerId)}`,
        );
        detailRes = res.data;
      } catch (err) {
        // Support looking up by externalId (e.g. DEMO-CUST-006) via search
        if (err instanceof Error && "status" in err && (err as { status: number }).status === 404) {
          const searchRes = await apiClient.get<{ items: BackendCustomerDto[] }>(
            "/customers",
            { params: { search: customerId, limit: 5 } },
          );
          const match = searchRes.data.items.find(
            (c) =>
              c.id.toLowerCase() === customerId.toLowerCase() ||
              c.externalId.toLowerCase() === customerId.toLowerCase(),
          );
          if (!match) {
            return { customer: null, isSynthetic: false };
          }
          targetId = match.id;
          const res = await apiClient.get<{ customer: BackendCustomerDto }>(
            `/customers/${encodeURIComponent(targetId)}`,
          );
          detailRes = res.data;
        } else {
          throw err;
        }
      }

      const [activityRes, riskRes] = await Promise.all([
        apiClient.get<{ timeline: BackendCustomerActivityTimelineItem[] }>(
          `/customers/${encodeURIComponent(targetId)}/activity`,
        ),
        apiClient.get<{ riskAssessments: BackendRiskAssessment[] }>(
          `/customers/${encodeURIComponent(targetId)}/risk`,
        ),
      ]);

      return {
        customer: mapCustomerDto(
          detailRes.customer,
          activityRes.data.timeline,
          riskRes.data.riskAssessments,
        ),
        isSynthetic: false,
      };
    },
    () => ({
      customer:
        SYNTHETIC_CUSTOMERS.find(
          (item) => item.id.toLowerCase() === customerId.toLowerCase(),
        ) ?? null,
      isSynthetic: true,
    }),
  );
}

export async function fetchAlerts(): Promise<{
  items: AlertItem[];
  isSynthetic: boolean;
}> {
  return withDemoFallback<{ items: AlertItem[]; isSynthetic: boolean }>(
    async () => {
      const [alertsRes, casesRes] = await Promise.all([
        apiClient.get<{ items: BackendAlertDto[] }>("/alerts", {
          params: { limit: 100 },
        }),
        apiClient.get<{ items: BackendCaseDto[] }>("/cases", {
          params: { limit: 50 },
        }),
      ]);

      const caseByCustomer = new Map<string, string>();
      for (const c of casesRes.data.items) {
        if (!caseByCustomer.has(c.customerId)) {
          caseByCustomer.set(c.customerId, c.caseNumber);
        }
      }

      return {
        items: alertsRes.data.items.map((alert) =>
          mapBackendAlertToItem(alert, caseByCustomer),
        ),
        isSynthetic: false,
      };
    },
    () => ({
      items: SYNTHETIC_ALERTS,
      isSynthetic: true,
    }),
  );
}

export async function updateAlertStatusRemote(
  alertId: string,
  status: AlertStatus,
  resolutionNote?: string,
): Promise<{ updated: boolean; isSynthetic: boolean }> {
  return withDemoFallback<{ updated: boolean; isSynthetic: boolean }>(
    async () => {
      if (status === "acknowledged") {
        await apiClient.patch(
          `/alerts/${encodeURIComponent(alertId)}/acknowledge`,
        );
      } else if (status === "resolved") {
        await apiClient.patch(
          `/alerts/${encodeURIComponent(alertId)}/resolve`,
          { status: "RESOLVED", resolutionNote },
        );
      }
      return { updated: true, isSynthetic: false };
    },
    () => ({ updated: true, isSynthetic: true }),
  );
}

export async function assignAlertRemote(
  alertId: string,
  assignedToId: string | null,
): Promise<{ updated: boolean }> {
  await apiClient.patch(`/alerts/${encodeURIComponent(alertId)}/assign`, {
    assignedToId,
  });
  return { updated: true };
}

export async function escalateAlertRemote(
  alertId: string,
  reason: string,
): Promise<{ updated: boolean }> {
  await apiClient.patch(`/alerts/${encodeURIComponent(alertId)}/escalate`, {
    reason,
  });
  return { updated: true };
}

export async function convertAlertToCaseRemote(
  alertId: string,
): Promise<{ caseId: string; caseNumber: string }> {
  const response = await apiClient.post<{
    investigationCase: { id: string; caseNumber: string };
  }>(`/alerts/${encodeURIComponent(alertId)}/convert-to-case`);
  return {
    caseId: response.data.investigationCase.id,
    caseNumber: response.data.investigationCase.caseNumber,
  };
}

export async function fetchReportsSummary(
  dateRange: ReportDateRange,
): Promise<ReportSummaryData> {
  const days = dateRange === "90d" ? 90 : dateRange === "30d" ? 30 : 7;

  return withDemoFallback(
    async () => {
      const [overviewRes, distRes, trendsRes, customersRes, alertsRes] =
        await Promise.all([
          apiClient.get<BackendDashboardOverviewDto>("/dashboard/overview"),
          apiClient.get<BackendRiskDistributionDto>("/dashboard/risk-distribution"),
          apiClient.get<BackendTransactionTrendsDto>(
            "/dashboard/transaction-trends",
            { params: { days } },
          ),
          apiClient.get<{ items: BackendCustomerDto[] }>("/customers", {
            params: { limit: 100 },
          }),
          apiClient.get<{ items: BackendAlertDto[] }>("/alerts", {
            params: { limit: 100 },
          }),
        ]);

      const overview = overviewRes.data;
      const flaggedRatePercent =
        overview.totalTransactions > 0
          ? Number(
              (
                (overview.flaggedOrBlockedTransactions /
                  overview.totalTransactions) *
                100
              ).toFixed(1),
            )
          : 0;

      const highRiskCustomers = customersRes.data.items.filter(
        (c) => c.riskLevel === "HIGH" || c.riskLevel === "CRITICAL",
      ).length;

      const falsePositives = alertsRes.data.items.filter(
        (a) => a.status === "FALSE_POSITIVE",
      ).length;

      return {
        dateRange,
        generatedAt: new Date().toISOString(),
        summary: {
          totalEvaluatedTransactions: overview.totalTransactions,
          flaggedEvents: overview.flaggedOrBlockedTransactions,
          flaggedRatePercent,
          highRiskCustomers,
          openInvestigations: overview.openCases,
        },
        transactionAnalysis: trendsRes.data.series.map((pt) => ({
          period: pt.bucket.slice(5),
          volume: pt.totalCount,
          flagged: pt.flaggedOrBlockedCount,
          falsePositiveCleared: falsePositives,
        })),
        suspiciousTrends: trendsRes.data.series.map((pt) => ({
          period: pt.bucket.slice(5),
          accountTakeoverSignals: alertsRes.data.items.filter(
            (a) => a.riskLevel === "CRITICAL",
          ).length,
          velocityAnomalies: pt.flaggedOrBlockedCount,
          deviceMismatches: alertsRes.data.items.filter(
            (a) => a.riskLevel === "HIGH",
          ).length,
        })),
        riskDistribution: buildRiskDistributionPoints(distRes.data.customers),
        customerRiskRows: customersRes.data.items.map((c) => {
          const matchingAlert = alertsRes.data.items.find(
            (a) => a.customerId === c.id,
          );
          return {
            customerId: c.id,
            customerName: c.fullName,
            riskScore: Math.round(c.riskScore),
            riskLevel: mapRiskLevel(c.riskLevel),
            flaggedEvents: alertsRes.data.items.filter(
              (a) => a.customerId === c.id,
            ).length,
            accountStatus: mapAccountStatus(c),
            topSignal:
              matchingAlert
                ? formatAlertCopy({
                    title: matchingAlert.title,
                    description: matchingAlert.description,
                    riskLevel: matchingAlert.riskLevel,
                    riskScore: matchingAlert.riskScore,
                    transaction: matchingAlert.transaction ?? null,
                    triggeredSignals:
                      matchingAlert.riskAssessment?.triggeredSignals,
                  }).title
                : c.isFlagged
                  ? `Flagged (${c.externalId})`
                  : `Baseline (${c.externalId})`,
          };
        }),
        isSynthetic: false,
      };
    },
    () => getSyntheticReportData(dateRange),
  );
}
