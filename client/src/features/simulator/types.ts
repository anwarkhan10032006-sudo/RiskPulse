export type SimulationScenarioCode =
  | "ACCOUNT_TAKEOVER"
  | "COORDINATED_MULTI_ACCOUNT"
  | "SUSPICIOUS_BENEFICIARY_MOD"
  | "RAPID_VELOCITY"
  | "SHARED_DEVICE_ACROSS_ACCOUNTS"
  | "MONEY_MULE_CHAIN";

export interface SimulatorScenarioItem {
  code: SimulationScenarioCode;
  name: string;
  description: string;
}

export type DetectionOutcomeLabel =
  | "Blocked"
  | "Flagged"
  | "Detected"
  | "Not Detected";

export type SimpleRiskBand = "Low" | "Medium" | "High";

export interface SimulationRunRecord {
  id: string;
  scenarioCode: SimulationScenarioCode;
  scenarioName: string;
  createdAt: string;
  detectionResult: DetectionOutcomeLabel;
  riskScore: number;
  riskBand: SimpleRiskBand;
  alertsGenerated: number;
  alertSummary: string;
  suspiciousActivities: string[];
}
