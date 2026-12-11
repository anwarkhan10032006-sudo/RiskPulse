import type {
  AccountTakeoverAssessment,
  AtoClassification,
  AtoSignalEvidence,
  BehaviouralBaselineSummary,
  BiometricVerificationSummary,
  DeviceRecord,
  DigitalSignatureVerificationResult,
} from "@/features/customer-intelligence/types";
import type { CustomerSummary, RiskLevel } from "@/types/risk";

export interface AtoCorrelationInput {
  customer: CustomerSummary;
  devices: readonly DeviceRecord[];
  lastSignatureResult: DigitalSignatureVerificationResult | null;
  behaviourSummary: BehaviouralBaselineSummary;
  biometricSummary: BiometricVerificationSummary;
}

/**
 * Multi-signal Account Takeover (ATO) correlation engine.
 *
 * Hard policy invariant:
 * A new device or single IP/location signal on its own MUST NEVER classify
 * an account as possible account takeover. At least 2 independent signal
 * categories are required for escalation.
 */
export function evaluateAccountTakeoverRisk(
  input: AtoCorrelationInput,
): AccountTakeoverAssessment {
  const {
    customer,
    devices,
    lastSignatureResult,
    behaviourSummary,
    biometricSummary,
  } = input;

  const hasNewDevice = devices.some((d) => d.isNewDevice);
  const unusualDeviceReasons = devices.flatMap((d) => d.unusualReasons);
  const hasUnusualPosture =
    devices.some((d) => d.trustLevel === "anomalous") ||
    unusualDeviceReasons.length >= 2;

  const hasFailedOrTamperedSignature =
    lastSignatureResult !== null && !lastSignatureResult.verified;
  const hasVerifiedSignature =
    lastSignatureResult !== null && lastSignatureResult.verified;

  const loginIndicators = (customer.indicators ?? []).filter(
    (ind) =>
      ind.label.toLowerCase().includes("travel") ||
      ind.label.toLowerCase().includes("login") ||
      ind.category === "network",
  );
  const hasUnusualLogin = loginIndicators.length > 0;

  const hasRapidProfileChanges =
    behaviourSummary.currentProfileModsInSession >= 2;
  const hasBehaviouralDrift = behaviourSummary.driftDetected;
  const hasBiometricOrLivenessFailure =
    biometricSummary.livenessStatus === "failed" ||
    biometricSummary.faceMatchStatus === "failed";

  const evidenceItems: AtoSignalEvidence[] = [
    {
      id: "ato-new-device",
      signalKey: "new_device",
      label: "New or Unrecognized Device",
      active: hasNewDevice,
      weight: 15,
      severity: "medium",
      evidenceDetail: hasNewDevice
        ? "One or more newly observed device references exist on this account."
        : "Only previously recognized devices observed.",
    },
    {
      id: "ato-device-posture",
      signalKey: "unusual_device_posture",
      label: "Unusual Device Posture / Timezone Shift",
      active: hasUnusualPosture,
      weight: 18,
      severity: "high",
      evidenceDetail: hasUnusualPosture
        ? unusualDeviceReasons[0] ?? "Device marked anomalous."
        : "No multi-factor device posture anomalies detected.",
    },
    {
      id: "ato-signature",
      signalKey: "unverified_signature",
      label: "Cryptographic Key Verification Failure",
      active: hasFailedOrTamperedSignature,
      weight: 24,
      severity: "high",
      evidenceDetail: hasFailedOrTamperedSignature
        ? `Signature rejected: ${lastSignatureResult?.rejectionReason ?? "verification failed"}`
        : hasVerifiedSignature
          ? "Latest ECDSA P-256 challenge verified (proves key possession only)."
          : "No failed cryptographic signature observed.",
    },
    {
      id: "ato-login",
      signalKey: "unusual_login_activity",
      label: "Unusual Login / Travel Activity",
      active: hasUnusualLogin,
      weight: 20,
      severity: "high",
      evidenceDetail: hasUnusualLogin
        ? loginIndicators.map((i) => i.description).join(" ")
        : "No anomalous login travel pattern in current summary.",
    },
    {
      id: "ato-profile-mods",
      signalKey: "rapid_profile_changes",
      label: "Rapid Unexpected Profile Modifications",
      active: hasRapidProfileChanges,
      weight: 22,
      severity: "high",
      evidenceDetail: hasRapidProfileChanges
        ? `${behaviourSummary.currentProfileModsInSession} profile edits recorded in current session.`
        : "Profile modification count within baseline.",
    },
    {
      id: "ato-behaviour-drift",
      signalKey: "behavioural_drift",
      label: "Behavioural Baseline Drift",
      active: hasBehaviouralDrift,
      weight: 20,
      severity: "high",
      evidenceDetail: hasBehaviouralDrift
        ? behaviourSummary.anomalyIndicators.map((a) => a.label).join(", ")
        : "Session timing and interaction patterns match baseline.",
    },
    {
      id: "ato-biometric-liveness",
      signalKey: "biometric_liveness_failure",
      label: "Biometric or Liveness Verification Failure",
      active: hasBiometricOrLivenessFailure,
      weight: 25,
      severity: "critical",
      evidenceDetail: hasBiometricOrLivenessFailure
        ? biometricSummary.failureReason ??
          "Liveness or manual verification check failed."
        : "No failed biometric or liveness check.",
    },
  ];

  const activeItems = evidenceItems.filter((item) => item.active);

  // Group into independent security categories so new_device + posture don't count twice as independent
  const independentCategories = new Set<string>();
  for (const item of activeItems) {
    if (
      item.signalKey === "new_device" ||
      item.signalKey === "unusual_device_posture"
    ) {
      independentCategories.add("device");
    } else if (
      item.signalKey === "rapid_profile_changes" ||
      item.signalKey === "behavioural_drift"
    ) {
      independentCategories.add("behaviour");
    } else {
      independentCategories.add(item.signalKey);
    }
  }

  const rawScore = activeItems.reduce((sum, item) => sum + item.weight, 0);
  const independentCategoryCount = independentCategories.size;

  // Enforce non-single-signal ATO policy
  let classification: AtoClassification = "normal";
  let corroboratedRiskLevel: RiskLevel = "low";
  let requiresEscalation = false;
  let cappedScore = Math.min(100, rawScore);

  if (activeItems.length === 0) {
    classification = "normal";
    corroboratedRiskLevel = "low";
  } else if (independentCategoryCount < 2) {
    classification = "single_signal_informational";
    corroboratedRiskLevel = "medium";
    cappedScore = Math.min(35, rawScore);
    requiresEscalation = false;
  } else if (independentCategoryCount >= 3 || cappedScore >= 55) {
    classification = "possible_account_takeover";
    corroboratedRiskLevel = cappedScore >= 75 ? "critical" : "high";
    requiresEscalation = true;
  } else {
    classification = "elevated_review";
    corroboratedRiskLevel = "high";
    requiresEscalation = true;
  }

  return {
    customerId: customer.id,
    classification,
    corroboratedRiskLevel,
    riskScore: cappedScore,
    activeSignalCount: activeItems.length,
    independentCategoryCount,
    evidenceItems,
    supportingEvidence: activeItems.map(
      (i) => `${i.label}: ${i.evidenceDetail}`,
    ),
    requiresEscalation,
    policyNote:
      independentCategoryCount < 2 && activeItems.length > 0
        ? "Policy Guardrail Active: Single-category signals (such as a new device or IP alone) never trigger an Account Takeover classification."
        : "Corroborated multi-signal risk indicators require analyst review before any account restriction.",
    evaluatedAt: new Date().toISOString(),
    isSynthetic: true,
  };
}
