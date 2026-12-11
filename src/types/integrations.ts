export type IntegrationModuleStatus =
  | "awaiting_module"
  | "contract_ready"
  | "integrated";

export interface ModuleIntegrationPoint {
  id: string;
  name: string;
  owner: "Person 2" | "Person 3" | "Person 4";
  route: string;
  featureDirectory: string;
  status: IntegrationModuleStatus;
  capabilities: string[];
  expectedApiPrefix: string;
  notes: string;
}

export interface CustomerIntelligenceContract {
  customerId: string;
  onboardingStatus?: string;
  faceVerificationStatus?: string;
  livenessCheckStatus?: string;
  deviceTrustLevel?: string;
  digitalSignatureVerified?: boolean;
  behaviouralRiskSignals?: string[];
}

export interface FraudIntelligenceContract {
  customerId?: string;
  investigationId?: string;
  transactionMonitoringStatus?: string;
  linkedAccountCount?: number;
  attackReplayAvailable?: boolean;
  copilotSummaryAvailable?: boolean;
}
