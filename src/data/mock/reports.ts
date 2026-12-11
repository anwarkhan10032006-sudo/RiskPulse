import type { ReportDateRange, ReportSummaryData } from "@/types/risk";
import { SYNTHETIC_CUSTOMERS } from "./customers";

const RANGE_MULTIPLIER: Record<ReportDateRange, number> = {
  "7d": 1,
  "30d": 4.1,
  "90d": 11.8,
};

export function getSyntheticReportData(dateRange: ReportDateRange): ReportSummaryData {
  const m = RANGE_MULTIPLIER[dateRange];

  return {
    dateRange,
    generatedAt: "2026-12-11T13:50:00Z",
    summary: {
      totalEvaluatedTransactions: Math.round(284910 * m),
      flaggedEvents: Math.round(342 * m),
      flaggedRatePercent: 0.12,
      highRiskCustomers: Math.round(900 * (dateRange === "7d" ? 1 : 1.15)),
      openInvestigations: Math.round(24 * (dateRange === "7d" ? 1 : 1.8)),
    },
    transactionAnalysis: [
      { period: "Week 1", volume: Math.round(64000 * (m / 2)), flagged: Math.round(78 * (m / 2)), falsePositiveCleared: Math.round(29 * (m / 2)) },
      { period: "Week 2", volume: Math.round(71200 * (m / 2)), flagged: Math.round(86 * (m / 2)), falsePositiveCleared: Math.round(31 * (m / 2)) },
      { period: "Week 3", volume: Math.round(69800 * (m / 2)), flagged: Math.round(82 * (m / 2)), falsePositiveCleared: Math.round(27 * (m / 2)) },
      { period: "Week 4", volume: Math.round(79910 * (m / 2)), flagged: Math.round(96 * (m / 2)), falsePositiveCleared: Math.round(34 * (m / 2)) },
    ],
    suspiciousTrends: [
      { period: "P1", accountTakeoverSignals: Math.round(18 * m), velocityAnomalies: Math.round(26 * m), deviceMismatches: Math.round(21 * m) },
      { period: "P2", accountTakeoverSignals: Math.round(22 * m), velocityAnomalies: Math.round(31 * m), deviceMismatches: Math.round(19 * m) },
      { period: "P3", accountTakeoverSignals: Math.round(19 * m), velocityAnomalies: Math.round(29 * m), deviceMismatches: Math.round(27 * m) },
      { period: "P4", accountTakeoverSignals: Math.round(25 * m), velocityAnomalies: Math.round(35 * m), deviceMismatches: Math.round(30 * m) },
    ],
    riskDistribution: [
      { level: "low", label: "Low Risk", count: 11240, percentage: 75.8 },
      { level: "medium", label: "Medium Risk", count: 2680, percentage: 18.1 },
      { level: "high", label: "High Risk", count: 720, percentage: 4.9 },
      { level: "critical", label: "Critical Risk", count: 180, percentage: 1.2 },
    ],
    customerRiskRows: SYNTHETIC_CUSTOMERS.map((c) => ({
      customerId: c.id,
      customerName: c.name,
      riskScore: c.riskScore,
      riskLevel: c.riskLevel,
      flaggedEvents: c.activities?.filter((a) => a.flagged).length ?? 0,
      accountStatus: c.accountStatus,
      topSignal: c.indicators?.[0]?.label ?? "Baseline Telemetry",
    })),
    isSynthetic: true,
  };
}
