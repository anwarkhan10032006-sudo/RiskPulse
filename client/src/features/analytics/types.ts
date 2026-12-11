export interface DetectionOverviewMetrics {
  totalAssessments: number;
  alertsGenerated: number;
  confirmedFraudCases: number;
  falsePositiveCases: number;
  verifiedCaseOutcomes: number;
}

export interface RiskDistributionBucket {
  level: "Low" | "Medium" | "High";
  count: number;
}

export interface TriggeredPatternItem {
  label: string;
  count: number;
}

export interface DetectionTrendPoint {
  date: string;
  label: string;
  totalActivity: number;
  flaggedOrBlocked: number;
}

export interface DetectionRuleItem {
  id: string;
  code: string;
  name: string;
  description: string;
  enabled: boolean;
  triggerCount: number;
}

export interface ModelAnalyticsData {
  overview: DetectionOverviewMetrics;
  riskDistribution: RiskDistributionBucket[];
  topPatterns: TriggeredPatternItem[];
  trends: DetectionTrendPoint[];
  rules: DetectionRuleItem[];
}
