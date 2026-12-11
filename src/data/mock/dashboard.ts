import type { DashboardOverviewData } from "@/types/risk";
import { SYNTHETIC_ALERTS } from "./notifications";

/**
 * Synthetic dashboard metrics for demo fallback when Person 2 APIs are unavailable.
 */
export const SYNTHETIC_DASHBOARD_OVERVIEW: DashboardOverviewData = {
  kpis: {
    totalCustomersMonitored: 14820,
    totalTransactionsMonitored: 284910,
    suspiciousActivitiesDetected: 342,
    criticalAndHighAlerts: 29,
    overallRiskIndex: 42,
    overallRiskLevel: "medium",
    detectionModelNote:
      "Synthetic telemetry preview: Risk scores represent weighted behavioural, device, and transaction indicators—not confirmed fraud.",
  },
  transactionTrends: [
    { date: "Dec 05", totalTransactions: 36200, flaggedTransactions: 41, highRiskCount: 9 },
    { date: "Dec 06", totalTransactions: 38900, flaggedTransactions: 48, highRiskCount: 12 },
    { date: "Dec 07", totalTransactions: 34100, flaggedTransactions: 37, highRiskCount: 8 },
    { date: "Dec 08", totalTransactions: 41500, flaggedTransactions: 53, highRiskCount: 15 },
    { date: "Dec 09", totalTransactions: 43800, flaggedTransactions: 59, highRiskCount: 17 },
    { date: "Dec 10", totalTransactions: 44900, flaggedTransactions: 49, highRiskCount: 13 },
    { date: "Dec 11", totalTransactions: 45510, flaggedTransactions: 55, highRiskCount: 16 },
  ],
  riskDistribution: [
    { level: "low", label: "Low Risk", count: 11240, percentage: 75.8 },
    { level: "medium", label: "Medium Risk", count: 2680, percentage: 18.1 },
    { level: "high", label: "High Risk", count: 720, percentage: 4.9 },
    { level: "critical", label: "Critical Risk", count: 180, percentage: 1.2 },
  ],
  recentAlerts: SYNTHETIC_ALERTS.slice(0, 5),
  recentInvestigations: [
    {
      id: "inv-1",
      caseId: "CASE-401",
      title: "Cross-border wire velocity & device mismatch",
      customerId: "CUST-1042",
      customerName: "Aarav Mehta",
      assignee: "Investigator Team A",
      status: "escalated",
      updatedAt: "2026-12-11T13:44:00Z",
      severity: "critical",
      isSynthetic: true,
    },
    {
      id: "inv-2",
      caseId: "CASE-402",
      title: "Anonymized relay & KYC liveness retries",
      customerId: "CUST-1178",
      customerName: "Elena Rostova",
      assignee: "Senior Analyst",
      status: "in_progress",
      updatedAt: "2026-12-11T12:15:00Z",
      severity: "critical",
      isSynthetic: true,
    },
    {
      id: "inv-3",
      caseId: "CASE-403",
      title: "Shared emulator signature linkage review",
      customerId: "CUST-1089",
      customerName: "Priya Nair",
      assignee: "Fraud Ops Queue",
      status: "open",
      updatedAt: "2026-12-11T13:25:00Z",
      severity: "high",
      isSynthetic: true,
    },
    {
      id: "inv-4",
      caseId: "CASE-398",
      title: "Headless automation & refresh spike",
      customerId: "CUST-1290",
      customerName: "Ananya Sharma",
      assignee: "Automated Safeguard",
      status: "closed",
      updatedAt: "2026-12-10T22:10:00Z",
      severity: "high",
      isSynthetic: true,
    },
  ],
  detectionStats: {
    avgTriageMinutes: 6.4,
    alertsResolved24h: 84,
    escalatedCases: 11,
    monitoredChannels: 5,
  },
  isSynthetic: true,
};
