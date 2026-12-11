# Customer Intelligence & Security Module (Person 3)

## Overview
This module implements Person 3's Customer Intelligence & Security capabilities for RiskPulse inside Person 1's shared `AppShell` at `/customer-intelligence` (`src/app/(workspace)/customer-intelligence/page.tsx`), exported via `src/features/customer-intelligence/index.ts`.

## Implemented Capabilities
1. **Customer Onboarding & Information Management (`onboardingService.ts`, `onboardingSchema.ts`, `CustomerOnboardingPanel.tsx`):**
   - Zod-validated onboarding form (personal, contact, account type, monthly volume tier, identity document upload).
   - File MIME (`image/jpeg`, `image/png`, `application/pdf`) and size (`<= 5 MB`) validation plus client-side `SHA-256` file digest (`utils/sha256.ts`).
   - Verification progress tracker, customer information editor, and deterministic suspicious-onboarding indicators (disposable domains, rapid submission speed, high volume tier, duplicate document digest).
2. **Device Intelligence (`deviceCollector.ts`, `deviceService.ts`, `DeviceAndSignaturePanel.tsx`):**
   - Collects strictly permitted browser/device metadata (platform family, browser family, viewport class, timezone, language, concurrency bucket, secure-context flag) and generates a non-invasive `devref_*` reference.
   - Tracks known vs. newly observed devices, device activity history, and unusual posture alerts (timezone shifts, non-secure context), clearly separated from cryptographic device identity.
3. **Digital Signature Generation & Verification (`cryptoKeyStore.ts`, `signatureService.ts`):**
   - Real Web Crypto **ECDSA P-256** key pair generation (`privateKey.extractable === false`).
   - Stores non-extractable `CryptoKey` handles in **IndexedDB** (`riskpulse_ci_keystore`) with an in-memory fallback when IndexedDB is unavailable — private keys are never exported, logged, or sent over the network.
   - Issues fresh single-use nonces, signs canonical payloads with `ECDSA` + `SHA-256`, verifies via SPKI public keys, and rejects tampered signatures, tampered payloads, expired challenges, and replayed challenge IDs.
   - Clearly labelled as **Local Cryptographic Adapter** while Person 2's backend signature verifier is unavailable.
4. **Face Detection, Reference Fallback & Liveness (`faceBiometrics.ts`, `FaceAndLivenessPanel.tsx`):**
   - Explicit customer consent checkbox prior to requesting `navigator.mediaDevices.getUserMedia`.
   - Permission error handling (`NotAllowedError`, `NotFoundError`, `NotReadableError`, non-secure context) and immediate camera track cleanup on stop/unmount.
   - Face presence detection using native `window.FaceDetector` when supported, or a clearly labelled **Prototype Heuristic Canvas Presence** fallback — explicitly distinguishing face presence from identity recognition.
   - Interactive liveness challenges (`head_movement`, `blink_or_expression`, `continuity_hold`) and basic static-frame presentation heuristics, **explicitly labelled as prototype/heuristic checks (not certified deepfake detection)**, with retry and **Manual Verification Fallback**.
   - **Honest Blocker:** Automated reference-image identity comparison is blocked until an evaluated face-embedding model or Person 2 biometric matching microservice is integrated.
5. **Behavioural Intelligence (`behaviourTracker.ts`, `BehaviouralAndAtoPanel.tsx`):**
   - Collects structural metadata only (session start, section navigation, onboarding completion duration, profile modification counts, session frequency).
   - Strict `sanitizeBehaviourMetadata()` strips password/keystroke/typed-text/PII keys before storing or returning events.
   - Compares current session metrics against customer baseline using Recharts visualizations, activity timeline, and explainable drift indicators.
6. **Multi-Signal Account Takeover (ATO) Correlation (`atoCorrelation.ts`):**
   - Correlates 7 signal types across independent categories (device, cryptographic signature, login activity, profile changes, behavioural drift, biometric/liveness failure).
   - Enforces the safety invariant that a single new device or IP indicator alone never flags `possible_account_takeover`.

## Person 2 Proposed Backend API Contracts
All endpoints await implementation on `origin/Backend` (relative to `NEXT_PUBLIC_API_BASE_URL`):
- `POST /customers`, `GET /customers`, `GET /customers/:id`, `PATCH /customers/:id`
- `POST /devices/register`, `GET /devices/:customerId`, `POST /devices/verify`
- `POST /signatures/keys` (public SPKI key only), `POST /signatures/challenge`, `POST /signatures/verify`
- `POST /behaviour/events` (sanitized structural telemetry only), `GET /behaviour/:customerId`, `GET /behaviour/:customerId/analysis`
- `GET /customers/:id/intelligence-summary` (returns `CustomerIntelligenceSignalSummary`)

## Person 4 Integration Instructions
Person 4 (`/fraud-intelligence`) can import directly from `@/features/customer-intelligence`:

```ts
import {
  getCustomerIntelligenceSignalSummary,
  type CustomerIntelligenceSignalSummary,
} from "@/features/customer-intelligence";
```

- Deep-link from Fraud Investigation to Customer Intelligence: `/customer-intelligence?customerId=<id>`
- Deep-link from Customer Intelligence to Fraud Investigation: `/fraud-intelligence?customerId=<id>`
- `CustomerIntelligenceSignalSummary` includes `onboardingStatus`, `faceVerificationStatus`, `livenessCheckStatus`, `deviceTrustLevel`, `registeredDeviceCount`, `digitalSignatureVerified`, `behaviouralRiskSignals`, `atoSignals`, `corroboratedAtoRisk`, `explainableIndicators`, and `isSynthetic`.
