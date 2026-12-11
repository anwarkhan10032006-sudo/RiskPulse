# Customer Intelligence & Security Module (Person 3)

## Overview
This directory contains Person 3's Customer Intelligence & Security module for RiskPulse. It mounts cleanly inside Person 1's shared `AppShell` at `/customer-intelligence` (`src/app/(workspace)/customer-intelligence/page.tsx`) via `src/features/customer-intelligence/index.ts`.

## Folder Structure (Phase 1 Foundation)
```text
src/features/customer-intelligence/
  components/
    CustomerIntelligenceWorkspace.tsx   # Main module shell, customer selector, section tabs
    ModuleCapabilityStatus.tsx          # Read-only browser security/media API probe display
    PhaseSectionCard.tsx                # Phase-gated placeholder cards for Phase 2 & Phase 3
  data/
    syntheticFoundation.ts              # Labelled synthetic Phase 1 adapter & endpoint specs
  services/
    capabilities.ts                     # SSR-safe Web Crypto, MediaDevices, IndexedDB probe
    customerIntelApi.ts                 # Isolated backend adapter with synthetic fallback
  types/
    index.ts                            # Domain types + Person 4 CustomerIntelligenceSignalSummary
  index.ts                              # Public module boundary exports
  README.md                             # Integration contracts and module documentation
```

## Shared Frontend Boundaries (Person 1)
- Preserves Person 1's `AppShell`, `Sidebar`, `TopNav`, `AuthContext`, `src/components/ui/*`, `src/components/shared/*`, and `src/services/api/client.ts`.
- Honors `?customerId=<id>` deep links from `/customers` and `/customers/[id]`, and exposes `?customerId=<id>` deep links to Person 4's `/fraud-intelligence` for `Admin` and `Investigator` roles.
- Labels all synthetic fallback responses with `isSynthetic: true` and `<SyntheticDataBadge />`.

## Proposed Backend API Contracts (Person 2)
All paths below are relative to `NEXT_PUBLIC_API_BASE_URL` (e.g., `http://localhost:8000/api/v1`) and await confirmation from Person 2 (`origin/Backend`):

| Domain | Method | Proposed Path | Request Summary | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| Customer | `POST` | `/customers` | `{ fullName, email, phone, accountType, documentType, documentDigestSha256 }` | `CustomerSummary & OnboardingRecord` |
| Customer | `GET` | `/customers` | Optional pagination/filter params | `CustomerSummary[]` |
| Customer | `GET` | `/customers/:id` | Path param `:id` | `CustomerSummary` |
| Device | `POST` | `/devices/register` | `{ customerId, deviceReference, platformSummary, browserFamily, timezone }` | `DeviceRecord` |
| Device | `GET` | `/devices/:customerId` | Path param `:customerId` | `DeviceRecord[]` |
| Device | `POST` | `/devices/verify` | `{ customerId, deviceId, challengeId?, signatureBase64? }` | `{ trustLevel, isNewDevice, unusualReasons }` |
| Signature | `POST` | `/signatures/keys` | `{ customerId, deviceId, publicKeySpkiBase64, algorithm: "ECDSA-P256" }` | `{ keyId, registeredAt }` |
| Signature | `POST` | `/signatures/challenge` | `{ customerId, deviceId, keyId }` | `DigitalSignatureChallenge` |
| Signature | `POST` | `/signatures/verify` | `{ keyId, challengeId, signatureBase64 }` | `DigitalSignatureVerificationResult` |
| Behaviour | `POST` | `/behaviour/events` | `{ customerId, sessionId, events: [{ type, timestamp, durationMs }] }` | `{ acceptedCount }` |
| Behaviour | `GET` | `/behaviour/:customerId` | Path param `:customerId` | `BehaviouralTimelineEvent[]` |
| Behaviour | `GET` | `/behaviour/:customerId/analysis` | Path param `:customerId` | `BehaviouralBaselineSummary` |
| Summary | `GET` | `/customers/:id/intelligence-summary` | Path param `:id` | `CustomerIntelligenceSignalSummary` |

### Backend Security Rules
- **Digital Signatures:** Never accept or store private keys on the server. Store only the client's public key (`ECDSA P-256`), issue single-use short-lived challenges, and verify with `SHA-256`.
- **Behavioural Telemetry:** Accept only structural interaction metadata (navigation events, timings, modification counts). Never accept passwords, keystroke characters, or private messages.
- **Biometrics:** Store consent metadata and verification statuses/scores rather than unnecessary raw camera images.

## Person 4 Handoff Contract (`CustomerIntelligenceSignalSummary`)
Defined in `src/features/customer-intelligence/types/index.ts` and exported from `@/features/customer-intelligence`. Extends Person 1's `CustomerIntelligenceContract` (`@/types/integrations`):

```ts
export interface CustomerIntelligenceSignalSummary extends CustomerIntelligenceContract {
  customerId: string;
  customerName?: string;
  accountStatus?: AccountStatus;
  riskLevel: RiskLevel;
  riskScore: number;
  onboardingStatus: OnboardingVerificationStatus;
  faceVerificationStatus: BiometricCheckStatus;
  livenessCheckStatus: LivenessStatus;
  deviceTrustLevel: DeviceTrustLevel;
  registeredDeviceCount: number;
  digitalSignatureVerified: boolean;
  behaviouralRiskSignals: string[];
  atoSignals: string[];
  corroboratedAtoRisk: boolean;
  explainableIndicators: RiskIndicator[];
  lastEvaluatedAt: string;
  isSynthetic: boolean;
}
```

## Phase 1 Status & Limitations
- **Completed:** Module architecture, TypeScript domain contracts, SSR-safe browser capability surface probe, isolated API adapter, and tabbed workspace shell.
- **Deferred:** Customer onboarding submission forms, device registration, Web Crypto ECDSA P-256 key generation/signing (Phase 2), and face detection, liveness, behavioural tracking, and ATO scoring (Phase 3).
- **Current Data Source:** Uses Person 1's customer directory/synthetic fixtures (`isSynthetic: true`) until Person 2's backend APIs are implemented.
