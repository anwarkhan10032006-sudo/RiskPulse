/**
 * Integration boundary for Person 3: Customer Intelligence & Security.
 * Phase 1 exposes the workspace shell, domain contracts, browser capability probe,
 * and isolated API adapter without premature Phase 2/3 biometric or crypto flows.
 */
export { CustomerIntelligenceWorkspace } from "./components/CustomerIntelligenceWorkspace";
export { detectBrowserCapabilities } from "./services/capabilities";
export {
  loadCustomerDirectoryForIntel,
  loadCustomerSignalSummary,
} from "./services/customerIntelApi";
export {
  PROPOSED_PERSON2_ENDPOINTS,
  buildSyntheticSignalSummary,
} from "./data/syntheticFoundation";
export type {
  AccountTakeoverAssessment,
  AdapterResult,
  BackendContractStatus,
  BehaviouralBaselineSummary,
  BiometricCheckStatus,
  BiometricVerificationSummary,
  BrowserCapabilityReport,
  CustomerIntelligenceSectionId,
  CustomerIntelligenceSignalSummary,
  DeviceRecord,
  DeviceTrustLevel,
  DigitalSignatureChallenge,
  DigitalSignatureVerificationResult,
  LivenessStatus,
  OnboardingRecord,
  OnboardingVerificationStatus,
  ProposedEndpointSpec,
} from "./types";
