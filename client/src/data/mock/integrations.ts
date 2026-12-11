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
      "Integrated from origin/Backend (PostgreSQL + Prisma). Frontend connects via NEXT_PUBLIC_API_BASE_URL and NEXT_PUBLIC_WS_URL.",
  },
  {
    id: "customer-intelligence",
    name: "Customer Intelligence & Security",
    owner: "Person 3",
    route: "/customer-intelligence",
    featureDirectory: "src/features/customer-intelligence/",
    status: "integrated",
    expectedApiPrefix: "/api/customers · /api/devices · /api/behaviour",
    capabilities: [
      "Customer onboarding & SHA-256 document verification",
      "Consent-gated face detection, prototype liveness & manual fallback",
      "Permitted device intelligence & Web Crypto ECDSA P-256 signatures",
      "Behavioural baseline drift & multi-signal ATO correlation",
    ],
    notes:
      "Merged into Frontend from Customer-intelligence and wired to Person 2's /customers, /devices, and /behaviour endpoints with synthetic fallback for client-only biometrics.",
  },
  {
    id: "fraud-intelligence",
    name: "Fraud Intelligence & Investigation",
    owner: "Person 4",
    route: "/fraud-intelligence",
    featureDirectory: "src/features/transaction-monitoring/ & src/features/investigation/",
    status: "integrated",
    expectedApiPrefix: "/api/transactions · /api/cases · /api/network",
    capabilities: [
      "Real-time transaction monitoring & evaluation",
      "Investigation case management & notes workflow",
      "Cross-account linkage & fraud network graph",
      "Verification recommendations (synthetic fallback pending backend endpoint)",
    ],
    notes:
      "Merged into Frontend from Fraud-intelligence and wired to Person 2's /transactions, /cases, and /network endpoints plus Person 3's CustomerIntelligenceSignalSummary.",
  },
];
