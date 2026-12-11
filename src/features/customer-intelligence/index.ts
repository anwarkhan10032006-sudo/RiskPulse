/**
 * Integration boundary for Person 3: Customer Intelligence & Security.
 */
export { CustomerIntelligenceWorkspace } from "./components/CustomerIntelligenceWorkspace";
export { detectBrowserCapabilities } from "./services/capabilities";
export {
  cacheCustomerSignalSummary,
  composeCustomerSignalSummary,
  getCachedCustomerSignalSummary,
  getCustomerIntelligenceSignalSummary,
  loadCustomerDirectoryForIntel,
  loadCustomerSignalSummary,
} from "./services/customerIntelApi";
export {
  buildOnboardingProgressSteps,
  createInitialOnboardingRecordFromCustomer,
  evaluateOnboardingIndicators,
  validateAndBuildOnboardingRecord,
  validateProfileUpdate,
} from "./services/onboardingService";
export {
  appendDeviceSignatureEvent,
  bindCryptographicKeyToDevice,
  evaluateDevicePosture,
  registerOrUpdateDeviceRecord,
  seedSyntheticDevicesFromCustomer,
} from "./services/deviceService";
export {
  LocalSignatureChallengeRegistry,
  createFreshChallenge,
  generateDeviceEcdsaKeyPair,
  loadStoredKeyMetadataForCustomer,
  signChallengeWithStoredKey,
  tamperBase64Signature,
} from "./services/signatureService";
export {
  analyzeFramePresencePixels,
  detectFacePresenceFromVideo,
  evaluateLivenessFromFrameSamples,
  mapCameraErrorToState,
} from "./services/faceBiometrics";
export {
  analyzeBehaviouralDrift,
  createSanitizedBehaviourEvent,
  sanitizeBehaviourMetadata,
  seedBehaviourBaselineForCustomer,
} from "./services/behaviourTracker";
export { evaluateAccountTakeoverRisk } from "./services/atoCorrelation";
export { collectPermittedDeviceMetadata } from "./utils/deviceCollector";
export {
  computeBytesSha256Hex,
  computeFileSha256Hex,
  computeStringSha256Hex,
} from "./utils/sha256";
export {
  PROPOSED_PERSON2_ENDPOINTS,
  buildSyntheticSignalSummary,
} from "./data/syntheticFoundation";
export type {
  AccountTakeoverAssessment,
  AdapterResult,
  AtoClassification,
  AtoSignalEvidence,
  BackendContractStatus,
  BehaviouralBaselineSummary,
  BehaviouralEventType,
  BiometricCheckStatus,
  BiometricVerificationSummary,
  BrowserCapabilityReport,
  CameraPermissionState,
  CustomerAccountType,
  CustomerIntelligenceSectionId,
  CustomerIntelligenceSignalSummary,
  CustomerOnboardingInput,
  CustomerProfileUpdateInput,
  DeviceActivityEvent,
  DeviceRecord,
  DeviceTrustLevel,
  DigitalSignatureChallenge,
  DigitalSignatureVerificationResult,
  FaceDetectionResult,
  IdentityDocumentType,
  KeyPairMetadata,
  LivenessChallengeType,
  LivenessCheckResult,
  LivenessStatus,
  MonthlyVolumeTier,
  OnboardingProgressStep,
  OnboardingRecord,
  OnboardingVerificationStatus,
  PermittedDeviceMetadata,
  ProposedEndpointSpec,
  ReferenceComparisonResult,
  SanitizedBehaviourEvent,
} from "./types";
