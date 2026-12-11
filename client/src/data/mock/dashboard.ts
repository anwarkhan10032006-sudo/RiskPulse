import type { DashboardOverviewData } from "@/types/risk";

export const SYNTHETIC_DASHBOARD_OVERVIEW: DashboardOverviewData = {
  kpis: {
    totalCustomersMonitored: 0,
    totalTransactionsMonitored: 0,
    suspiciousActivitiesDetected: 0,
    criticalAndHighAlerts: 0,
    overallRiskIndex: 0,
    overallRiskLevel: "low",
    detectionModelNote:
      "Risk scores represent weighted behavioural, device, network, and transaction indicators—not standalone proof of fraud.",
  },
  transactionTrends: [],
  riskDistribution: [
    { level: "low", label: "Low Risk", count: 0, percentage: 0 },
    { level: "medium", label: "Medium Risk", count: 0, percentage: 0 },
    { level: "high", label: "High Risk", count: 0, percentage: 0 },
    { level: "critical", label: "Critical Risk", count: 0, percentage: 0 },
  ],
  recentAlerts: [],
  recentInvestigations: [],
  detectionStats: {
    avgTriageMinutes: 0,
    alertsResolved24h: 0,
    escalatedCases: 0,
    monitoredChannels: 0,
  },
  isSynthetic: false,
};
