import type { ReportDateRange, ReportSummaryData } from "@/types/risk";

export function getSyntheticReportData(
  dateRange: ReportDateRange,
): ReportSummaryData {
  return {
    dateRange,
    generatedAt: new Date().toISOString(),
    summary: {
      totalEvaluatedTransactions: 0,
      flaggedEvents: 0,
      flaggedRatePercent: 0,
      highRiskCustomers: 0,
      openInvestigations: 0,
    },
    transactionAnalysis: [],
    suspiciousTrends: [],
    riskDistribution: [
      { level: "low", label: "Low Risk", count: 0, percentage: 0 },
      { level: "medium", label: "Medium Risk", count: 0, percentage: 0 },
      { level: "high", label: "High Risk", count: 0, percentage: 0 },
      { level: "critical", label: "Critical Risk", count: 0, percentage: 0 },
    ],
    customerRiskRows: [],
    isSynthetic: false,
  };
}
