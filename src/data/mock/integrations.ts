import type { ModuleIntegrationPoint } from "@/types/integrations";

export const MODULE_INTEGRATION_POINTS: ModuleIntegrationPoint[] = [
  {
    id: "backend-core",
    name: "Central Backend & Fraud Engine",
    owner: "Person 2",
    route: "API Gateway",
    featureDirectory: "server/src/",
    status: "integrated",
    expectedApiPrefix: "/api",
    capabilities: [
      "Bearer JWT authentication & RBAC (ADMIN, INVESTIGATOR, ANALYST)",
      "Customers, devices (ECDSA P-256), behaviour, transactions, alerts, cases & network graph",
      "Real-time Socket.IO alert stream (alert:created, alert:updated)",
    ],
    notes:
      "Implemented on branch origin/Backend (PostgreSQL + Prisma). Frontend connects via NEXT_PUBLIC_API_BASE_URL and NEXT_PUBLIC_WS_URL.",
  },
  {
    id: "customer-intelligence",
    name: "Customer Intelligence & Security",
    owner: "Person 3",
    route: "/customer-intelligence",
    featureDirectory: "src/features/customer-intelligence/",
    status: "contract_ready",
    expectedApiPrefix: "/api/customers · /api/devices · /api/behaviour",
    capabilities: [
      "Customer onboarding & SHA-256 document verification",
      "Consent-gated face detection, prototype liveness & manual fallback",
      "Permitted device intelligence & Web Crypto ECDSA P-256 signatures",
      "Behavioural baseline drift & multi-signal ATO correlation",
    ],
    notes:
      "Implemented on branch origin/Customer-intelligence (commit 2632359). Host route preserves ?customerId= deep links and live backend customer context pending branch merge.",
  },
  {
    id: "fraud-intelligence",
    name: "Fraud Intelligence & Investigation",
    owner: "Person 4",
    route: "/fraud-intelligence",
    featureDirectory: "src/features/transaction-monitoring/ & src/features/investigation/",
    status: "contract_ready",
    expectedApiPrefix: "/api/transactions · /api/alerts · /api/network · /api/cases",
    capabilities: [
      "Real-time transaction monitoring & evaluation",
      "Cross-account linkage & fraud network graph",
      "Case management workflow & investigator feedback",
      "Recommendations & investigation workbench",
    ],
    notes:
      "Implemented on branch origin/Fraud-intelligence (commit 7ff1b0a). Host route preserves ?customerId= and ?investigationId= deep links pending branch merge.",
  },
];
