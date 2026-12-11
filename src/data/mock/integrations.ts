import type { ModuleIntegrationPoint } from "@/types/integrations";

export const MODULE_INTEGRATION_POINTS: ModuleIntegrationPoint[] = [
  {
    id: "backend-core",
    name: "Central Backend & Fraud Engine",
    owner: "Person 2",
    route: "API Gateway",
    featureDirectory: "src/services/api/",
    status: "contract_ready",
    expectedApiPrefix: "/api/v1",
    capabilities: [
      "Authentication, registration, password reset & RBAC enforcement",
      "Customer risk scoring, alert generation & report aggregation",
      "Real-time Socket.IO alert stream",
    ],
    notes:
      "Branch origin/Backend is currently at Initial commit; frontend automatically switches to live REST calls when NEXT_PUBLIC_API_BASE_URL responds.",
  },
  {
    id: "customer-intelligence",
    name: "Customer Intelligence & Security",
    owner: "Person 3",
    route: "/customer-intelligence",
    featureDirectory: "src/features/customer-intelligence/",
    status: "awaiting_module",
    expectedApiPrefix: "/api/v1/customer-intelligence",
    capabilities: [
      "Customer onboarding workflow",
      "Face verification & liveness detection",
      "Device security & digital signatures",
      "Behavioural intelligence profiling",
    ],
    notes:
      "Branch origin/Customer-intelligence is currently at Initial commit. Host page accepts ?customerId= deep links from Customer Overview and Alerts.",
  },
  {
    id: "fraud-intelligence",
    name: "Fraud Intelligence & Investigation",
    owner: "Person 4",
    route: "/fraud-intelligence",
    featureDirectory: "src/features/transaction-monitoring/ & src/features/investigation/",
    status: "awaiting_module",
    expectedApiPrefix: "/api/v1/fraud-intelligence",
    capabilities: [
      "Real-time transaction monitoring",
      "Cross-account linkage & fraud network graph",
      "Attack replay timeline & AI investigation copilot",
      "Case management workflow",
    ],
    notes:
      "Branch origin/Fraud-intelligence is currently at Initial commit. Host page accepts ?customerId= and ?investigationId= deep links from Dashboard, Customers, and Notifications.",
  },
];
