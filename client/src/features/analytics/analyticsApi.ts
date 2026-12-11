import { apiClient } from "@/lib/apiClient";
import type {
  DetectionRuleItem,
  DetectionTrendPoint,
  ModelAnalyticsData,
  RiskDistributionBucket,
  TriggeredPatternItem,
} from "./types";

interface BackendAnalyticsOverviewDto {
  groundTruthMetrics: {
    labeledSamples: number;
    truePositives: number;
    falsePositives: number;
  };
  operationalMetrics: {
    totalCustomers: number;
    flaggedCustomers: number;
    totalAlerts: number;
  };
  scoreDistribution: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
    CRITICAL: number;
  };
  patternFrequency: Array<{
    patternCode: string;
    count: number;
  }>;
  modelDrift: {
    sampleCount: number;
  };
}

interface BackendRiskEngineConfigDto {
  rules: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    enabled: boolean;
    hitCount: number;
  }>;
}

interface BackendTrendsDto {
  series: Array<{
    bucket: string;
    totalCount: number;
    flaggedOrBlockedCount: number;
  }>;
}

const PATTERN_LABELS: Record<string, string> = {
  VELOCITY_CRITICAL_BURST: "Rapid burst of transactions",
  VELOCITY_ELEVATED_FREQUENCY: "Elevated transaction frequency",
  AMOUNT_EXTREME_DEVIATION: "Unusually large transfer amount",
  AMOUNT_HIGH_DEVIATION: "Above-average transfer amount",
  AMOUNT_MONTHLY_VOLUME_SPIKE: "Monthly volume spike",
  DEVICE_UNTRUSTED_HIGH_VALUE: "Unrecognised device on high-value transfer",
  DEVICE_UNTRUSTED: "Unrecognised device activity",
  DEVICE_MISSING_SIGNATURE: "Unverified device key",
  IP_NEW_UNSEEN_ADDRESS: "New network address",
  LOCATION_IMPOSSIBLE_TRAVEL: "Rapid location change",
  LOCATION_COUNTRY_MISMATCH: "Unusual country activity",
  CONTEXT_RECENT_PROFILE_CHANGE: "Recent profile or beneficiary change",
  CONTEXT_BEHAVIOURAL_DEVIATION: "Unusual session behaviour",
  TX_NEW_BENEFICIARY_RAPID_TRANSFER: "Immediate transfer to new recipient",
  TX_RAPID_FUND_MOVEMENT: "Rapid outward fund movement",
  TX_SPLITTING_STRUCTURING: "Repeated smaller transfers",
  TX_CROSS_ACCOUNT_CORRELATION: "Shared device, network, or recipient",
  STATISTICAL_OUTLIER: "Unusual activity compared with history",
};

function toReadablePatternName(
  patternCode: string,
  ruleNameByCode: Map<string, string>,
): string {
  if (PATTERN_LABELS[patternCode]) {
    return PATTERN_LABELS[patternCode];
  }
  const fromRule = ruleNameByCode.get(patternCode);
  if (fromRule) {
    return fromRule;
  }
  return patternCode
    .replace(/^(TX|CONTEXT|DEVICE|IP|LOCATION|VELOCITY|AMOUNT)_/, "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatTrendDateLabel(bucket: string): string {
  const date = new Date(bucket);
  if (Number.isNaN(date.getTime())) return bucket;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

export async function fetchModelAnalyticsData(
  signal?: AbortSignal,
): Promise<ModelAnalyticsData> {
  const [analyticsRes, engineRes, trendsRes] = await Promise.all([
    apiClient.get<BackendAnalyticsOverviewDto>("/analytics/overview", {
      timeoutMs: 20000,
      signal,
    }),
    apiClient.get<BackendRiskEngineConfigDto>("/risk-engine/config", {
      timeoutMs: 20000,
      signal,
    }),
    apiClient.get<BackendTrendsDto>("/dashboard/transaction-trends", {
      params: { days: 7 },
      timeoutMs: 20000,
      signal,
    }),
  ]);

  const analytics = analyticsRes.data;
  const rulesRaw = engineRes.data.rules ?? [];
  const trendsRaw = trendsRes.data.series ?? [];

  const ruleNameByCode = new Map<string, string>(
    rulesRaw.map((r) => [r.code, r.name]),
  );

  const riskDistribution: RiskDistributionBucket[] = [
    { level: "Low", count: analytics.scoreDistribution?.LOW ?? 0 },
    { level: "Medium", count: analytics.scoreDistribution?.MEDIUM ?? 0 },
    {
      level: "High",
      count:
        (analytics.scoreDistribution?.HIGH ?? 0) +
        (analytics.scoreDistribution?.CRITICAL ?? 0),
    },
  ];

  // Aggregate pattern frequencies under human-readable names so zero raw codes appear
  const patternTotals = new Map<string, number>();
  for (const item of analytics.patternFrequency ?? []) {
    const label = toReadablePatternName(item.patternCode, ruleNameByCode);
    patternTotals.set(label, (patternTotals.get(label) ?? 0) + item.count);
  }
  const topPatterns: TriggeredPatternItem[] = Array.from(
    patternTotals.entries(),
  )
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const trends: DetectionTrendPoint[] = trendsRaw.map((point) => ({
    date: point.bucket,
    label: formatTrendDateLabel(point.bucket),
    totalActivity: point.totalCount ?? 0,
    flaggedOrBlocked: point.flaggedOrBlockedCount ?? 0,
  }));

  const rules: DetectionRuleItem[] = rulesRaw.map((rule) => ({
    id: rule.id,
    code: rule.code,
    name: rule.name,
    description: rule.description,
    enabled: Boolean(rule.enabled),
    triggerCount: rule.hitCount ?? 0,
  }));

  return {
    overview: {
      totalAssessments: analytics.modelDrift?.sampleCount ?? 0,
      alertsGenerated: analytics.operationalMetrics?.totalAlerts ?? 0,
      confirmedFraudCases: analytics.groundTruthMetrics?.truePositives ?? 0,
      falsePositiveCases: analytics.groundTruthMetrics?.falsePositives ?? 0,
      verifiedCaseOutcomes: analytics.groundTruthMetrics?.labeledSamples ?? 0,
    },
    riskDistribution,
    topPatterns,
    trends,
    rules,
  };
}

export async function updateDetectionRuleStatus(
  ruleCode: string,
  enabled: boolean,
): Promise<void> {
  await apiClient.patch(
    `/risk-engine/rules/${encodeURIComponent(ruleCode)}`,
    { enabled },
    { timeoutMs: 15000 },
  );
}
