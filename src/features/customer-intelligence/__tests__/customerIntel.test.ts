import assert from "node:assert/strict";
import nodeCrypto from "node:crypto";
import test from "node:test";
import { evaluateAccountTakeoverRisk } from "@/features/customer-intelligence/services/atoCorrelation";
import {
  analyzeBehaviouralDrift,
  createSanitizedBehaviourEvent,
  sanitizeBehaviourMetadata,
  seedBehaviourBaselineForCustomer,
} from "@/features/customer-intelligence/services/behaviourTracker";
import { composeCustomerSignalSummary } from "@/features/customer-intelligence/services/customerIntelApi";
import {
  evaluateDevicePosture,
  registerOrUpdateDeviceRecord,
  seedSyntheticDevicesFromCustomer,
} from "@/features/customer-intelligence/services/deviceService";
import { evaluateLivenessFromFrameSamples } from "@/features/customer-intelligence/services/faceBiometrics";
import {
  createInitialOnboardingRecordFromCustomer,
  evaluateOnboardingIndicators,
  validateAndBuildOnboardingRecord,
} from "@/features/customer-intelligence/services/onboardingService";
import {
  LocalSignatureChallengeRegistry,
  generateDeviceEcdsaKeyPair,
  p1363ToDerBase64,
  signChallengeWithStoredKey,
  spkiBase64ToPem,
  tamperBase64Signature,
} from "@/features/customer-intelligence/services/signatureService";
import { computeStringSha256Hex } from "@/features/customer-intelligence/utils/sha256";
import type { CustomerSummary } from "@/types/risk";

const SAMPLE_CUSTOMER: CustomerSummary = {
  id: "CUST-9001",
  name: "Test Customer",
  email: "test.customer@example.demo",
  registeredAt: "2026-01-01",
  accountStatus: "active",
  riskScore: 15,
  riskLevel: "low",
  deviceSummary: "macOS Desktop · Chrome",
  lastActivityAt: "2026-12-11T10:00:00Z",
  indicators: [],
  activities: [],
  isSynthetic: true,
};

test("SHA-256 digest helper produces valid 64-char hex digest", async () => {
  const digest = await computeStringSha256Hex("riskpulse-id-document");
  assert.equal(digest.length, 64);
  assert.match(digest, /^[a-f0-9]{64}$/);
});

test("Onboarding Zod validation rejects underage and bad MIME, accepts valid input with suspicious indicators", async () => {
  const digest = await computeStringSha256Hex("sample-passport-bytes");

  const invalid = validateAndBuildOnboardingRecord({
    fullName: "A",
    email: "not-an-email",
    phone: "12",
    dateOfBirth: "2018-01-01",
    country: "IN",
    accountType: "checking",
    monthlyVolumeTier: "5k_to_25k",
    documentType: "passport",
    documentFileName: "doc.exe",
    documentMimeType: "application/x-msdownload",
    documentFileSizeBytes: 1024,
    documentDigestSha256: "short",
    formDurationSeconds: 12,
  });
  assert.equal(invalid.success, false);
  if (!invalid.success) {
    assert.ok(invalid.fieldErrors.fullName);
    assert.ok(invalid.fieldErrors.email);
    assert.ok(invalid.fieldErrors.dateOfBirth);
    assert.ok(invalid.fieldErrors.documentMimeType);
  }

  const suspicious = validateAndBuildOnboardingRecord(
    {
      fullName: "Rohan Verma",
      email: "rohan@mailinator.com",
      phone: "+91 98765 43210",
      dateOfBirth: "1995-03-12",
      country: "India",
      accountType: "checking",
      monthlyVolumeTier: "over_100k",
      documentType: "passport",
      documentFileName: "passport.pdf",
      documentMimeType: "application/pdf",
      documentFileSizeBytes: 245000,
      documentDigestSha256: digest,
      formDurationSeconds: 3.2,
    },
    new Set([digest]),
  );

  assert.equal(suspicious.success, true);
  if (suspicious.success) {
    assert.equal(suspicious.record.verificationStatus, "flagged");
    assert.ok(suspicious.record.suspiciousIndicators.length >= 3);
  }

  const cleanIndicators = evaluateOnboardingIndicators({
    fullName: "Meera Kapoor",
    email: "meera@company.example",
    phone: "+91 98111 22334",
    dateOfBirth: "1992-07-04",
    country: "India",
    accountType: "savings",
    monthlyVolumeTier: "5k_to_25k",
    documentType: "passport",
    documentFileName: "id.png",
    documentMimeType: "image/png",
    documentFileSizeBytes: 100000,
    documentDigestSha256: digest,
    formDurationSeconds: 42,
  });
  assert.equal(cleanIndicators.length, 0);
});

test("Device intelligence detects new device and timezone shift", () => {
  const known = seedSyntheticDevicesFromCustomer(SAMPLE_CUSTOMER);
  const evaluation = evaluateDevicePosture(
    {
      deviceReference: "devref_unseen_device",
      platformSummary: "Windows Desktop",
      browserFamily: "Mozilla Firefox",
      viewportClass: "desktop",
      timezone: "Europe/Berlin",
      language: "de-DE",
      concurrencyBucket: "standard",
      isSecureContext: true,
      collectedAt: new Date().toISOString(),
    },
    known,
  );
  assert.equal(evaluation.isNewDevice, true);
  assert.equal(evaluation.trustLevel, "anomalous");
  assert.equal(evaluation.unusualReasons.length, 2);

  const registered = registerOrUpdateDeviceRecord(
    SAMPLE_CUSTOMER.id,
    {
      deviceReference: known[0].deviceReference,
      platformSummary: "macOS Desktop",
      browserFamily: "Google Chrome",
      viewportClass: "desktop",
      timezone: known[0].timezone,
      language: "en-US",
      concurrencyBucket: "standard",
      isSecureContext: true,
      collectedAt: new Date().toISOString(),
    },
    known,
  );
  assert.equal(registered.isNewDevice, false);
});

test("Web Crypto ECDSA P-256 generates non-extractable private key, verifies fresh challenge, and rejects tamper/replay", async () => {
  const { metadata, record } = await generateDeviceEcdsaKeyPair(
    SAMPLE_CUSTOMER.id,
    "DEV-9001-01",
  );

  assert.equal(metadata.algorithm, "ECDSA-P256");
  assert.equal(metadata.privateKeyExtractable, false);
  assert.equal(record.privateKey.extractable, false);

  await assert.rejects(
    async () => {
      await globalThis.crypto.subtle.exportKey("pkcs8", record.privateKey);
    },
    { name: "InvalidAccessError" },
  );

  const registry = new LocalSignatureChallengeRegistry();
  registry.registerPublicKey(metadata.keyId, metadata.publicKeySpkiBase64);

  const challenge = registry.issueChallenge({
    customerId: SAMPLE_CUSTOMER.id,
    deviceId: "DEV-9001-01",
    keyId: metadata.keyId,
  });

  const sig = await signChallengeWithStoredKey(
    metadata.keyId,
    challenge.canonicalPayload,
    record.privateKey,
  );

  const okResult = await registry.verifySignature({
    keyId: metadata.keyId,
    challengeId: challenge.challengeId,
    payloadToVerify: challenge.canonicalPayload,
    signatureBase64: sig,
  });
  assert.equal(okResult.verified, true);

  // Verify DER + PEM conversion matches Node crypto.verify (Person 2 backend format)
  const pem = spkiBase64ToPem(metadata.publicKeySpkiBase64);
  const derSigBase64 = p1363ToDerBase64(sig);
  const nodeVerified = nodeCrypto.verify(
    "sha256",
    Buffer.from(challenge.canonicalPayload, "utf8"),
    nodeCrypto.createPublicKey(pem),
    Buffer.from(derSigBase64, "base64"),
  );
  assert.equal(nodeVerified, true);

  // Replay attempt must be rejected
  const replayResult = await registry.verifySignature({
    keyId: metadata.keyId,
    challengeId: challenge.challengeId,
    payloadToVerify: challenge.canonicalPayload,
    signatureBase64: sig,
  });
  assert.equal(replayResult.verified, false);
  assert.match(replayResult.rejectionReason ?? "", /Replay rejected/i);

  // Tampered signature on fresh challenge must be rejected
  const challenge2 = registry.issueChallenge({
    customerId: SAMPLE_CUSTOMER.id,
    deviceId: "DEV-9001-01",
    keyId: metadata.keyId,
  });
  const sig2 = await signChallengeWithStoredKey(
    metadata.keyId,
    challenge2.canonicalPayload,
    record.privateKey,
  );
  const tamperedSig = tamperBase64Signature(sig2);
  const tamperResult = await registry.verifySignature({
    keyId: metadata.keyId,
    challengeId: challenge2.challengeId,
    payloadToVerify: challenge2.canonicalPayload,
    signatureBase64: tamperedSig,
  });
  assert.equal(tamperResult.verified, false);

  // Tampered payload must also be rejected
  const payloadTamperResult = await registry.verifySignature({
    keyId: metadata.keyId,
    challengeId: challenge2.challengeId,
    payloadToVerify: `${challenge2.canonicalPayload}|tampered`,
    signatureBase64: sig2,
  });
  assert.equal(payloadTamperResult.verified, false);
});

test("Liveness heuristic rejects static identical frames and passes natural motion continuity", () => {
  const staticFrame = new Uint8ClampedArray(96 * 72).fill(120);
  const staticResult = evaluateLivenessFromFrameSamples({
    challengeType: "head_movement",
    frames: [staticFrame, staticFrame, staticFrame, staticFrame],
    presenceChecks: [true, true, true, true],
  });
  assert.equal(staticResult.status, "failed");
  assert.equal(staticResult.presentationAttackHeuristic, "static_suspect");
  assert.equal(staticResult.isPrototypeHeuristic, true);

  const dynamicFrames = [0, 1, 2, 3].map((step) => {
    const buf = new Uint8ClampedArray(96 * 72);
    for (let i = 0; i < buf.length; i += 1) {
      buf[i] = (i + step * 11) % 255;
    }
    return buf;
  });
  const passResult = evaluateLivenessFromFrameSamples({
    challengeType: "head_movement",
    frames: dynamicFrames,
    presenceChecks: [true, true, true, true],
  });
  assert.equal(passResult.status, "passed_heuristic");
});

test("Behavioural metadata sanitizer strips passwords, keystrokes, typed text, and PII", () => {
  const sanitized = sanitizeBehaviourMetadata({
    password: "SuperSecretPassword123",
    typedText: "hello world",
    keystrokeBuffer: "abc",
    email: "user@example.com",
    privateMessage: "confidential",
    targetTab: "onboarding",
    durationMs: 4200,
    isSimulated: true,
    longString: "x".repeat(120),
  });

  assert.equal("password" in sanitized, false);
  assert.equal("typedText" in sanitized, false);
  assert.equal("keystrokeBuffer" in sanitized, false);
  assert.equal("email" in sanitized, false);
  assert.equal("privateMessage" in sanitized, false);
  assert.equal(sanitized.targetTab, "onboarding");
  assert.equal(sanitized.durationMs, 4200);
  assert.equal(sanitized.longString, "[REDACTED_STRUCTURAL]");
});

test("ATO engine never flags a single new device alone and escalates only on corroborated multi-signal evidence", () => {
  const seedBeh = seedBehaviourBaselineForCustomer(SAMPLE_CUSTOMER);
  const cleanBehaviour = analyzeBehaviouralDrift({
    customerId: SAMPLE_CUSTOMER.id,
    events: seedBeh.initialEvents,
    baselineAvgFormSeconds: seedBeh.baselineAvgFormSeconds,
    baselineSessionFrequency24h: seedBeh.baselineSessionFrequency24h,
    baselineProfileModsPerSession: seedBeh.baselineProfileModsPerSession,
    sessionCount30d: seedBeh.sessionCount30d,
    currentSessionFrequency24h: 1,
  });

  const singleNewDeviceOnly = evaluateAccountTakeoverRisk({
    customer: SAMPLE_CUSTOMER,
    devices: [
      {
        deviceId: "DEV-NEW-1",
        customerId: SAMPLE_CUSTOMER.id,
        deviceReference: "devref_new_only",
        platformSummary: "macOS Desktop",
        browserFamily: "Chrome",
        timezone: "Asia/Kolkata",
        trustLevel: "new",
        firstSeenAt: "2026-12-11T10:00:00Z",
        lastSeenAt: "2026-12-11T10:00:00Z",
        isNewDevice: true,
        unusualReasons: [],
        activityHistory: [],
        isSynthetic: true,
      },
    ],
    lastSignatureResult: null,
    behaviourSummary: cleanBehaviour,
    biometricSummary: {
      customerId: SAMPLE_CUSTOMER.id,
      consentGranted: false,
      faceDetectionStatus: "not_started",
      faceMatchStatus: "not_started",
      matchConfidence: null,
      livenessStatus: "not_started",
      presentationAttackNote: "Not evaluated",
      isSynthetic: true,
    },
  });

  assert.equal(singleNewDeviceOnly.requiresEscalation, false);
  assert.equal(
    singleNewDeviceOnly.classification,
    "single_signal_informational",
  );

  // Now add independent behavioural drift + failed liveness + profile edits
  const driftEvents = [
    createSanitizedBehaviourEvent({
      customerId: SAMPLE_CUSTOMER.id,
      sessionId: "sess-1",
      eventType: "PROFILE_MODIFIED",
      targetSection: "onboarding",
    }),
    createSanitizedBehaviourEvent({
      customerId: SAMPLE_CUSTOMER.id,
      sessionId: "sess-1",
      eventType: "PROFILE_MODIFIED",
      targetSection: "onboarding",
    }),
    createSanitizedBehaviourEvent({
      customerId: SAMPLE_CUSTOMER.id,
      sessionId: "sess-1",
      eventType: "RAPID_ACTION_BURST",
      targetSection: "behaviour-ato",
    }),
  ];

  const driftBehaviour = analyzeBehaviouralDrift({
    customerId: SAMPLE_CUSTOMER.id,
    events: driftEvents,
    baselineAvgFormSeconds: 38,
    baselineSessionFrequency24h: 1.5,
    baselineProfileModsPerSession: 0.3,
    sessionCount30d: 10,
    currentSessionFrequency24h: 6,
  });

  const multiSignalAto = evaluateAccountTakeoverRisk({
    customer: SAMPLE_CUSTOMER,
    devices: [
      {
        deviceId: "DEV-NEW-2",
        customerId: SAMPLE_CUSTOMER.id,
        deviceReference: "devref_foreign",
        platformSummary: "Linux",
        browserFamily: "Firefox",
        timezone: "Europe/Berlin",
        trustLevel: "anomalous",
        firstSeenAt: "2026-12-11T10:00:00Z",
        lastSeenAt: "2026-12-11T10:00:00Z",
        isNewDevice: true,
        unusualReasons: ["Unrecognized device", "Timezone shift"],
        activityHistory: [],
        isSynthetic: true,
      },
    ],
    lastSignatureResult: {
      verified: false,
      keyId: "key_1",
      challengeId: "chl_1",
      algorithm: "ECDSA-P256-SHA256",
      verificationMode: "local_cryptographic_adapter",
      verifiedAt: "2026-12-11T10:01:00Z",
      rejectionReason: "Signature tampered",
      assuranceNote: "Test",
      isSynthetic: true,
    },
    behaviourSummary: driftBehaviour,
    biometricSummary: {
      customerId: SAMPLE_CUSTOMER.id,
      consentGranted: true,
      faceDetectionStatus: "face_detected_only",
      faceMatchStatus: "failed",
      matchConfidence: null,
      livenessStatus: "failed",
      presentationAttackNote: "Static suspect",
      failureReason: "Static presentation suspected",
      isSynthetic: true,
    },
  });

  assert.equal(multiSignalAto.requiresEscalation, true);
  assert.equal(multiSignalAto.classification, "possible_account_takeover");
  assert.ok(multiSignalAto.independentCategoryCount >= 3);
  assert.ok(multiSignalAto.supportingEvidence.length >= 4);

  const summaryForP4 = composeCustomerSignalSummary({
    customer: SAMPLE_CUSTOMER,
    onboarding: createInitialOnboardingRecordFromCustomer(SAMPLE_CUSTOMER),
    devices: [
      {
        deviceId: "DEV-NEW-2",
        customerId: SAMPLE_CUSTOMER.id,
        deviceReference: "devref_foreign",
        platformSummary: "Linux",
        browserFamily: "Firefox",
        timezone: "Europe/Berlin",
        trustLevel: "anomalous",
        firstSeenAt: "2026-12-11T10:00:00Z",
        lastSeenAt: "2026-12-11T10:00:00Z",
        isNewDevice: true,
        unusualReasons: ["Unrecognized device"],
        activityHistory: [],
        isSynthetic: true,
      },
    ],
    lastSignatureResult: null,
    biometricSummary: {
      customerId: SAMPLE_CUSTOMER.id,
      consentGranted: true,
      faceDetectionStatus: "face_detected_only",
      faceMatchStatus: "failed",
      matchConfidence: null,
      livenessStatus: "failed",
      presentationAttackNote: "Static suspect",
      isSynthetic: true,
    },
    behaviourSummary: driftBehaviour,
    atoAssessment: multiSignalAto,
  });

  assert.equal(summaryForP4.customerId, SAMPLE_CUSTOMER.id);
  assert.equal(summaryForP4.corroboratedAtoRisk, true);
  assert.ok(summaryForP4.atoSignals.length >= 3);
});
