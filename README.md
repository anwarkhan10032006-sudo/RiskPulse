# RiskPulse — Real-Time Fraudulent Behaviour Detection & Investigation Platform

RiskPulse is an explainable, real-time financial fraud detection, behavioural intelligence, cross-account network analysis, and investigation case management platform. It pairs a **Next.js 16 + React 19** analyst workbench with a **Node.js + Express + TypeScript + Prisma + Neon PostgreSQL + Socket.IO** backend engine.

---

## 1. Project Overview & Architectural Principles

Modern digital payment channels (UPI, IMPS, NEFT, cards) face rapid account takeovers (ATO), coordinated mule-ring laundering, and automated scripting attacks. Black-box fraud scores erode investigator trust and create compliance risk when legitimate customers are blocked without explanation.

**RiskPulse solves this with four core architectural principles:**

1. **Explainable Multi-Signal Risk Indicators (Not Black-Box Verdicts):** Every transaction receives a `0–100` risk score (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) accompanied by itemized `triggeredSignals` (point breakdown + evidence) and human-readable `explanations` explicitly framed as probabilistic risk indicators—never standalone proof of fraud.
2. **Investigative Network Graphs (Not Standalone Proof):** Cross-account relationship graphs surface stored and dynamically discovered links across shared devices, IP addresses, and beneficiary accounts with an explicit `metadata.isStandaloneProofOfFraud: false` disclaimer so analysts distinguish shared household/corporate networks from mule rings.
3. **Privacy-First Telemetry & Cryptographic Device Assurance:** Behavioural ingestion recursively rejects sensitive keys (`password`, `keystroke`, `typedText`, `pin`, `cvv`) at the Zod validation boundary, and device verification uses Node's `crypto.verify` (SHA-256 ECDSA/RSA) storing **public keys only**—never private keys.
4. **Role-Based Access Control & Full Auditability:** All protected REST endpoints and Socket.IO connections enforce JWT authentication and RBAC (`ADMIN`, `INVESTIGATOR`, `ANALYST`), while security-sensitive actions are recorded in `AuditLog`.

---

## 2. System Architecture & Multi-Branch Strategy

### High-Level Architecture

```text
+-------------------------------------------------------------------------------+
|                     Next.js 16 / React 19 Client (Port 3000)                  |
|  Branches: [Frontend]  [Customer-intelligence]  [Fraud-intelligence]          |
|  Env: NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api                      |
|       NEXT_PUBLIC_WS_URL=http://localhost:5000                                |
+---------------------------------------+---------------------------------------+
                                        |
              REST (Bearer JWT)         |         Socket.IO (JWT Handshake)
              /api/*                    |         alert:created / alert:updated
                                        v
+-------------------------------------------------------------------------------+
|                RiskPulse Backend Server (Branch: Backend -> server/)          |
|                     Node.js + Express + TypeScript (Port 5000)                |
|                                                                               |
|  +-----------------------+  +------------------------+  +------------------+  |
|  | Security & Validation |  | Modular REST Services  |  | Real-Time Hub    |  |
|  | Helmet, CORS, Morgan  |  | Auth, Customers,       |  | Socket.IO Server |  |
|  | JWT + RBAC, Zod       |  | Devices, Behaviour,    |  | Rooms: alerts,   |  |
|  | Privacy Key Guard     |  | Txns, Alerts, Network, |  | role:ADMIN/      |  |
|  +-----------------------+  | Cases, Dashboard, Docs |  | INVESTIGATOR/    |  |
|                             +-----------+------------+  | ANALYST          |  |
|                                         |               +------------------+  |
|                             +-----------v------------+                        |
|                             | Explainable Risk Engine|                        |
|                             | scorer.ts + signals.ts |                        |
|                             | + anomaly.detector.ts  |                        |
|                             +-----------+------------+                        |
+-----------------------------------------|-------------------------------------+
                                          | Prisma ORM (Pooled Runtime + Direct DDL)
                                          v
+-------------------------------------------------------------------------------+
|                      Neon PostgreSQL (16 Relational Models)                   |
+-------------------------------------------------------------------------------+
```

### Repository Branch Strategy

| Branch | Owner / Scope | Root Path | Primary Responsibilities |
| :--- | :--- | :--- | :--- |
| `main` | Integration / Release | `/` | Production-ready merged codebase |
| `Backend` | Person 2 (Backend & Architecture) | `server/` | Express API, Prisma + Neon schema, RBAC auth, Risk Engine, Socket.IO, OpenAPI docs, demo seeder & E2E verifier |
| `Frontend` | Person 1 (Core UI & Dashboard) | `/` (Next.js App Router) | Auth pages, AppShell, KPI Dashboard, Recharts analytics, live notifications (`src/services/api/*`, `src/services/notifications/realtime.ts`) |
| `Customer-intelligence` | Person 3 (Customer, Device & Behaviour) | `src/features/customer-intelligence/` | Customer onboarding, ECDSA P-256 device registration/signing, behavioural telemetry & ATO correlation |
| `Fraud-intelligence` | Person 4 (Network & Investigations) | `src/features/investigation/` & `src/features/transaction-monitoring/` | Transaction monitoring, cross-account network workbench, investigation cases, notes, and feedback loop |

---

## 3. Complete Tech Stack & Directory Structure

### Backend Stack (`server/`)
- **Runtime & Framework:** Node.js, Express 4, TypeScript 5 (`strict: true`, `ES2022`), `tsx`
- **Database & ORM:** Neon PostgreSQL (`DATABASE_URL` pooled + `DIRECT_URL` direct), Prisma 6
- **Security & Validation:** `helmet` (with route-scoped CSP for Swagger UI on `/api/docs`), `cors`, `morgan`, `bcryptjs` (12 salt rounds), `jsonwebtoken` (Bearer JWT + RBAC), `zod` (strict request & privacy-key validation), Node `crypto.verify` (SHA-256 ECDSA P-256 / RSA)
- **Real-Time & Documentation:** `socket.io` (JWT handshake auth), OpenAPI 3.0.3 JSON + Swagger UI (`swagger-ui-dist@5`)

### Frontend Stack (`Frontend` / `Customer-intelligence` / `Fraud-intelligence`)
- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling & UI:** Tailwind CSS v4, Radix UI (`dialog`, `dropdown-menu`, `slot`), Lucide Icons, Recharts
- **Client Integration:** `socket.io-client`, `zod`, `src/config/env.ts`, `src/services/api/client.ts`

### Backend Directory Tree (`server/`)

```text
server/
├── prisma/
│   ├── schema.prisma                 # 16 PostgreSQL models, 6 enums, Neon directUrl pooling
│   └── seed.ts                       # Idempotent [SYNTHETIC DEMO] seeder + ECDSA P-256 demo key
├── scripts/
│   └── verify-e2e.ts                 # Automated REST + live Socket.IO E2E verification suite
├── src/
│   ├── config/
│   │   ├── env.ts                    # Zod-validated environment configuration
│   │   └── prisma.ts                 # Singleton PrismaClient
│   ├── controllers/                  # 9 HTTP controllers (auth, customer, device, behaviour,
│   │                                 # transaction, alert, network, case, dashboard)
│   ├── docs/
│   │   └── openapi.ts                # OpenAPI 3.0.3 spec & Swagger UI HTML renderer
│   ├── middleware/
│   │   ├── auth.middleware.ts        # authenticate (JWT) & authorize (...roles)
│   │   ├── error.middleware.ts       # Standardized { success: false, message, errors? }
│   │   └── validate.middleware.ts    # Generic Zod body/query/params validator
│   ├── risk-engine/
│   │   ├── weights.config.ts         # Signal weights, thresholds, 0-100 cap & classifier
│   │   ├── signals.ts                # Velocity, amount, device, IP, Haversine, contextual signals
│   │   ├── anomaly.detector.ts       # Isolated Z-score statistical anomaly detector
│   │   └── scorer.ts                 # Risk orchestrator -> DB persistence + Socket.IO emit
│   ├── routes/
│   │   ├── index.ts                  # Mounts /health, /docs, /docs.json & all 9 API routers
│   │   └── *.routes.ts               # Modular domain routers
│   ├── services/                     # 9 domain services with Prisma transactions & AuditLog
│   ├── sockets/
│   │   └── alert.socket.ts           # Socket.IO JWT handshake, role rooms, alert broadcasts
│   ├── types/
│   │   └── shared.ts                 # Standalone TypeScript DTOs, enums & response envelopes
│   ├── utils/
│   │   ├── ApiError.ts               # Operational HTTP error class
│   │   └── jwt.ts                    # JWT sign/verify helpers
│   ├── validators/                   # Zod schemas & recursive sensitive-key guards
│   ├── app.ts                        # Express app setup (Helmet, CORS, Morgan, JSON, errors)
│   └── server.ts                     # HTTP + Socket.IO server & graceful shutdown
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── tsconfig.json
```

---

## 4. Database Schema & Data Models (Prisma + Neon PostgreSQL)

Defined in [`server/prisma/schema.prisma`](./server/prisma/schema.prisma) using PostgreSQL with `url = env("DATABASE_URL")` (Neon pooled `-pooler` endpoint) and `directUrl = env("DIRECT_URL")` (Neon direct endpoint for DDL/migrations).

### Enums (6)
- `Role`: `ADMIN`, `INVESTIGATOR`, `ANALYST`
- `KycStatus`: `PENDING`, `VERIFIED`, `REJECTED`, `FLAGGED`
- `RiskLevel`: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` *(also used for `InvestigationCase.priority`)*
- `TransactionStatus`: `PENDING`, `COMPLETED`, `FLAGGED`, `BLOCKED`, `FAILED`
- `AlertStatus`: `OPEN`, `ACKNOWLEDGED`, `INVESTIGATING`, `RESOLVED`, `FALSE_POSITIVE`
- `CaseStatus`: `OPEN`, `IN_PROGRESS`, `ESCALATED`, `CLOSED_CONFIRMED_FRAUD`, `CLOSED_FALSE_POSITIVE`

### Models (16)

| # | Model | Purpose & Key Fields |
| :-: | :--- | :--- |
| 1 | `User` | Staff accounts (`email` unique, `passwordHash`, `name`, `role`, `isActive`) |
| 2 | `Customer` | Monitored retail/business accounts (`externalId` unique, `fullName`, `email` unique, `phone`, `kycStatus`, `riskScore`, `riskLevel`, `isFlagged`) |
| 3 | `CustomerProfile` | 1:1 financial baseline (`customerId` unique, `address`, `city`, `country`, `occupation`, `expectedMonthlyVolume`, `averageTransactionAmount`, `preferredCurrency`, `lastProfileChangeAt`) |
| 4 | `Beneficiary` | Registered payees (`customerId`, `name`, `accountNumber`, `bankCode`, `relationship`, `isVerified`) |
| 5 | `Transaction` | Payment events (`customerId`, `beneficiaryId?`, `deviceId?`, `amount`, `currency`, `channel`, `status`, `ipAddress`, `location`, `country`, `latitude`, `longitude`, `riskScore`, `riskLevel`, `timestamp`) |
| 6 | `Device` | Customer devices (`customerId`, `fingerprintHash` unique, `deviceName`, `os`, `browser`, `isTrusted`, `firstSeenAt`, `lastSeenAt`) |
| 7 | `DeviceSignature` | Cryptographic public keys (`deviceId`, `publicKey` PEM, `algorithm` default `ECDSA-P256`, `isActive`, `registeredAt`, `revokedAt?`) — **never stores private keys** |
| 8 | `CustomerSession` | Session metadata (`customerId`, `deviceId?`, `tokenHash`, `ipAddress`, `userAgent`, `location`, `startedAt`, `expiresAt`, `isActive`) |
| 9 | `BehaviourEvent` | Privacy-safe behavioural telemetry (`customerId`, `sessionId?`, `deviceId?`, `eventType`, `actionCategory`, `durationMs?`, `metadata?`, `timestamp`) — **never stores passwords or raw keystrokes** |
| 10 | `RiskAssessment` | Explainable scoring record (`customerId`, `transactionId?` unique, `riskScore`, `riskLevel`, `triggeredSignals` JSON, `explanations` JSON, `modelUsed`, `supportingEventIds[]`) |
| 11 | `FraudAlert` | Actionable alert (`customerId`, `riskAssessmentId?`, `transactionId?`, `title`, `description`, `riskScore`, `riskLevel`, `status`, `acknowledgedById?`, `resolvedById?`) |
| 12 | `AccountRelationship` | Stored cross-account graph edges (`sourceCustomerId`, `targetCustomerId`, `relationshipType`, `sharedAttribute`, `confidenceScore`, `detectedAt`) |
| 13 | `InvestigationCase` | Case management (`caseNumber` unique e.g. `CASE-2026-XXXX`, `customerId`, `assignedToId?`, `title`, `summary`, `status`, `priority`) |
| 14 | `InvestigationNote` | Chronological analyst notes on a case (`caseId`, `authorId`, `content`) |
| 15 | `InvestigatorFeedback` | True/false-positive ground-truth labels (`caseId?`, `alertId?`, `investigatorId`, `isTruePositive`, `reason`) |
| 16 | `AuditLog` | Immutable operational trail (`userId?`, `action`, `entityType`, `entityId`, `details` JSON, `ipAddress`, `createdAt`) |

---

## 5. Hybrid Risk Scoring & Anomaly Detection Engine

Located in `server/src/risk-engine/` (`weights.config.ts`, `signals.ts`, `anomaly.detector.ts`, `scorer.ts`).

### Scoring & Action Thresholds

| Score Range | `RiskLevel` | Automatic Transaction Status | Automatic Side Effects |
| :---: | :---: | :---: | :--- |
| `0 – 29` | `LOW` | `COMPLETED` | Persists `RiskAssessment`, updates `Customer.riskScore` / `riskLevel` |
| `30 – 59` | `MEDIUM` | `COMPLETED` | Persists `RiskAssessment`, updates `Customer.riskScore` / `riskLevel` |
| `60 – 79` | `HIGH` | `FLAGGED` | Sets `Customer.isFlagged = true`, creates `OPEN` `FraudAlert`, emits Socket.IO `alert:created` |
| `80 – 100` | `CRITICAL` | `BLOCKED` (when `>= 85`, else `FLAGGED`) | Sets `Customer.isFlagged = true`, creates `OPEN` `FraudAlert`, emits Socket.IO `alert:created` |

*(Raw points are hard-capped via `Math.min(100, Math.round(rawScore))`.)*

### Signal Categories & Weights

| Signal Category | Max Points | Evaluation Logic |
| :--- | :-: | :--- |
| **Velocity Anomaly** | `40` | `>= 5` txns in 10 min or `>= 10` in 1 hr (`40` pts); `>= 3` in 10 min or `>= 6` in 1 hr (`30` pts) |
| **Amount Deviation** | `20` | `>= 5x` customer `averageTransactionAmount` (`20` pts); `>= 3x` (`14` pts); or `>= 50%` of `expectedMonthlyVolume` (`16` pts) |
| **Device Anomaly** | `15` | Unregistered/untrusted device on high-value transfer (`15` pts), untrusted device (`8` pts), or high-value transfer missing active public-key signature (`10` pts) |
| **IP / Network Anomaly** | `15` | IP address never observed in customer's prior transactions or sessions (`15` pts; first-ever IP is not penalized) |
| **Location / Geo-Velocity** | `10` | Haversine impossible travel (`> 100 km` at `> 900 km/h`, `10` pts) or country mismatch vs. profile (`10` pts) / prior txn (`8` pts) |
| **Behavioural Deviation** | `10` | Significant duration shift (`> 2.5x`) or rapid automation cadence (`< 150ms` bursts / `>= 20` events/min) |
| **Recent Profile Change** | `10` | `CustomerProfile.lastProfileChangeAt` modified within `24h` prior to transfer |
| **Statistical Outlier (`anomaly.detector.ts`)** | `15` | Isolated Z-score detector evaluating amount Z-score (`>= 2.5`), inter-transaction interval burst ratio, and behavioural duration Z-score (`>= 2.5`) |

### Isolated Statistical Detector (`anomaly.detector.ts`)
`detectStatisticalAnomalies(input: AnomalyDetectionInput): AnomalyDetectionResult` has **zero Prisma or Express dependencies**. It evaluates pure historical arrays and emits a clearly labelled `STATISTICAL_OUTLIER` indicator (*"not a trained ML fraud classifier"*). Any future TensorFlow.js / Python ML microservice can swap into this exact interface without modifying controllers or routes.

---

## 6. Complete REST API Reference (All 41 Endpoints)

- **Interactive Swagger UI:** `GET http://localhost:5000/api/docs`
- **OpenAPI 3.0.3 JSON:** `GET http://localhost:5000/api/docs.json`
- **Standard Response Envelope:** `{ "success": true, "message"?: "...", "data": { ... } }`
- **Standard Error Envelope:** `{ "success": false, "message": "...", "errors"?: { ... } }`

### System & Documentation (Public)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | — | Server uptime + PostgreSQL `SELECT 1` connectivity check |
| `GET` | `/api/docs` | Public | — | Interactive Swagger UI playground |
| `GET` | `/api/docs.json` | Public | — | OpenAPI 3.0.3 JSON specification |

### Authentication (`/api/auth`)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `{ name, email, password, role? }` | Hashes password (bcrypt), creates user, returns JWT + safe user |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | Verifies credentials, logs `USER_LOGIN` in `AuditLog`, returns JWT |
| `GET` | `/api/auth/me` | JWT (Any) | — | Returns currently authenticated user profile |

### Customers (`/api/customers`)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/customers` | JWT (Any) | `{ externalId, fullName, email, phone, kycStatus?, profile? }` | Creates `Customer` + `CustomerProfile` atomically; logs `CUSTOMER_CREATED` |
| `GET` | `/api/customers` | JWT (Any) | `?search=&riskLevel=&kycStatus=&isFlagged=&page=&limit=` | Paginated & filterable customer directory |
| `GET` | `/api/customers/:id` | JWT (Any) | `:id` | Customer with `profile`, `devices`, `beneficiaries`, latest 5 `riskAssessments` |
| `PATCH` | `/api/customers/:id` | `ADMIN`, `INVESTIGATOR` | Partial customer / profile fields | Updates customer/profile, sets `lastProfileChangeAt`, logs `CUSTOMER_UPDATED` |
| `GET` | `/api/customers/:id/activity` | JWT (Any) | `:id` | Unified chronological timeline (transactions, sessions, behaviour, alerts) |
| `GET` | `/api/customers/:id/risk` | JWT (Any) | `:id` | Current `riskScore`, `riskLevel`, and full `RiskAssessment` history |
| `GET` | `/api/customers/:id/transactions` | JWT (Any) | `:id`, `?status=&riskLevel=&page=&limit=` | Paginated transaction history for customer |
| `POST` | `/api/customers/:id/beneficiaries` | JWT (Any) | `{ name, accountNumber, bankCode, relationship?, isVerified? }` | Adds beneficiary, updates `lastProfileChangeAt`, logs `CUSTOMER_UPDATED` |

### Devices & Cryptographic Signatures (`/api/devices`)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/devices/register` | JWT (Any) | `{ customerId, fingerprintHash, deviceName?, os?, browser?, isTrusted?, publicKey?, algorithm? }` | Registers/updates device & optional PEM public key (rejects private keys) |
| `POST` | `/api/devices/verify` | JWT (Any) | `{ deviceId, challenge, signatureBase64 }` | Verifies SHA-256 signature via `crypto.verify`; updates `lastSeenAt` |
| `GET` | `/api/devices/:customerId` | JWT (Any) | `:customerId` | Lists registered devices and active public keys for customer |
| `GET` | `/api/devices/:deviceId/activity` | JWT (Any) | `:deviceId` | Recent transactions, sessions, and distinct customers seen on device |

### Behavioural Monitoring (`/api/behaviour`)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/behaviour/events` | JWT (Any) | Single event, array, or `{ events: [...] }` | Ingests permitted metadata; rejects `password`/`keystroke`/`typedText`/`pin`/`cvv` |
| `GET` | `/api/behaviour/:customerId` | JWT (Any) | `:customerId`, `?limit=50` | Retrieves recent behavioural events for customer |
| `GET` | `/api/behaviour/:customerId/analysis` | JWT (Any) | `:customerId` | Compares latest session/30m window against historical statistical baseline |

### Transactions (`/api/transactions`)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/transactions` | JWT (Any) | `{ customerId, amount, channel, currency?, beneficiaryId?, deviceId?, ipAddress?, location?, country?, latitude?, longitude? }` | Saves txn, runs `evaluateTransactionRisk()`, updates status, auto-creates alert if `>= 60` |
| `GET` | `/api/transactions` | JWT (Any) | `?status=&riskLevel=&customerId=&minAmount=&maxAmount=&page=&limit=` | Paginated & filterable transaction ledger |
| `GET` | `/api/transactions/:id` | JWT (Any) | `:id` | Detailed transaction with customer, beneficiary, device, assessment & alerts |

### Fraud Alerts (`/api/alerts`)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/alerts` | JWT (Any) | `?status=&riskLevel=&customerId=&page=&limit=` | Paginated alerts with customer, transaction & risk assessment |
| `GET` | `/api/alerts/history` | JWT (Any) | `?riskLevel=&customerId=&page=&limit=` | Resolved & false-positive alerts ordered by `updatedAt` desc |
| `GET` | `/api/alerts/:id` | JWT (Any) | `:id` | Full alert detail including `acknowledgedBy` and `resolvedBy` |
| `PATCH` | `/api/alerts/:id/acknowledge` | `ADMIN`, `INVESTIGATOR`, `ANALYST` | `:id` | Marks `ACKNOWLEDGED`, logs `ALERT_ACKNOWLEDGED`, emits `alert:updated` |
| `PATCH` | `/api/alerts/:id/resolve` | `ADMIN`, `INVESTIGATOR` | `{ status: "RESOLVED" \| "FALSE_POSITIVE", resolutionNote? }` | Resolves alert, logs `ALERT_RESOLVED`, emits `alert:updated` |

### Cross-Account Network (`/api/network`)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/network/:customerId` | JWT (Any) | `:customerId` | Combines stored `AccountRelationship` + dynamic shared device/IP/beneficiary edges with non-proof disclaimer |

### Investigation Cases (`/api/cases`)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/cases` | JWT (Any) | `?status=&priority=&assignedToId=&customerId=&page=&limit=` | Paginated investigation cases |
| `POST` | `/api/cases` | JWT (Any) | `{ customerId, title, summary, priority?, assignedToId? }` | Creates case with auto-generated `CASE-YYYY-XXXX`; logs `CASE_CREATED` |
| `GET` | `/api/cases/:id` | JWT (Any) | `:id` | Case details + notes (with authors) + feedback + recent customer alerts |
| `PATCH` | `/api/cases/:id` | `ADMIN`, `INVESTIGATOR` | `{ status?, priority?, assignedToId?, summary? }` | Updates case fields; logs `CASE_UPDATED` |
| `POST` | `/api/cases/:id/notes` | JWT (Any) | `{ content }` | Appends `InvestigationNote` authored by `req.user.id` |
| `POST` | `/api/cases/:id/feedback` | `ADMIN`, `INVESTIGATOR` | `{ isTruePositive, reason, alertId? }` | Records `InvestigatorFeedback`; logs `FEEDBACK_SUBMITTED` |

### Dashboard Aggregations (`/api/dashboard`)
| Method | Path | Auth / Roles | Params / Body | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/overview` | JWT (Any) | — | Real-time KPIs (`totalCustomers`, `flaggedCustomers`, `openAlerts`, `criticalAlerts`, `openCases`, `averageRiskScore`) |
| `GET` | `/api/dashboard/risk-distribution` | JWT (Any) | — | Customer & `RiskAssessment` counts grouped by `LOW`/`MEDIUM`/`HIGH`/`CRITICAL` |
| `GET` | `/api/dashboard/transaction-trends` | JWT (Any) | `?days=7` (`1` = hourly, `2..90` = daily) | Time-series transaction volume & flagged/blocked totals |
| `GET` | `/api/dashboard/recent-alerts` | JWT (Any) | — | Latest 10 `FraudAlert` records with customer summary |
| `GET` | `/api/dashboard/activity` | JWT (Any) | — | Latest 20 `AuditLog` entries with actor details |

---

## 7. Real-Time Socket.IO Event Contract

Implemented in [`server/src/sockets/alert.socket.ts`](./server/src/sockets/alert.socket.ts).

- **Origin:** `http://localhost:5000` (local) or `https://<your-render-service>.onrender.com` (production)
- **Authentication:** Pass the Bearer JWT in `auth.token` (preferred) or `Authorization: Bearer <token>` handshake header. Unauthenticated sockets are rejected before connection.
- **Rooms Joined Automatically:** `alerts` (global) and `role:<USER_ROLE>` (`role:ADMIN`, `role:INVESTIGATOR`, or `role:ANALYST`).

### Client Connection Example
```ts
import { io } from 'socket.io-client';

const socket = io(process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:5000', {
  auth: { token: jwtToken },
  transports: ['websocket'],
});

socket.on('socket:connected', (payload) => console.log('Connected:', payload));
socket.on('alert:created', (payload) => console.log('New alert:', payload.alert));
socket.on('alert:updated', (payload) => console.log('Updated alert:', payload.alert));
```

### Event Payloads

**`socket:connected`**
```json
{
  "userId": "cm...",
  "role": "ADMIN",
  "rooms": ["alerts", "role:ADMIN"],
  "connectedAt": "2026-12-11T15:00:00.000Z"
}
```

**`alert:created` / `alert:updated`**
```json
{
  "event": "alert:created",
  "timestamp": "2026-12-11T15:00:05.120Z",
  "alert": {
    "id": "cm...",
    "customerId": "cm...",
    "transactionId": "cm...",
    "riskAssessmentId": "cm...",
    "title": "CRITICAL Risk Transaction Indicator (95/100)",
    "description": "Elevated risk indicator triggered...",
    "riskScore": 95,
    "riskLevel": "CRITICAL",
    "status": "OPEN",
    "createdAt": "2026-12-11T15:00:05.100Z",
    "updatedAt": "2026-12-11T15:00:05.100Z"
  }
}
```

---

## 8. Cross-Branch Integration Guide (`Frontend`, `Customer-intelligence`, `Fraud-intelligence`)

All three frontend branches (`Frontend`, `Customer-intelligence`, `Fraud-intelligence`) run **Next.js 16** on **`http://localhost:3000`** and read their runtime endpoints from `src/config/env.ts`.

### Running Backend Locally Alongside Any Frontend Branch

1. **In `server/.env` (on `Backend` branch or after merge):**
   Ensure `CORS_ORIGIN` allows Next.js on port `3000`:
   ```env
   CORS_ORIGIN="http://localhost:3000,http://localhost:5173"
   ```
   Start the backend:
   ```bash
   cd server
   npm install
   npm run prisma:generate
   npm run prisma:push
   npm run seed
   npm run dev
   ```
2. **In the Next.js root `.env.local` (on `Frontend` / `Customer-intelligence` / `Fraud-intelligence`):**
   ```env
   NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api
   NEXT_PUBLIC_WS_URL=http://localhost:5000
   NEXT_PUBLIC_ENABLE_DEMO_DATA=false
   ```
   Start Next.js:
   ```bash
   npm install
   npm run dev
   ```

### Integration Playbook by Teammate Branch

- **Person 1 (`Frontend` — Core Dashboard, Auth & Live Alerts):**
  - Wire `src/contexts/AuthContext.tsx` and `src/services/auth/index.ts` to `POST /api/auth/login` and `GET /api/auth/me`, attaching `Authorization: Bearer <token>` in `src/services/api/client.ts`.
  - Feed `src/app/(workspace)/dashboard/page.tsx` and `DashboardCharts.tsx` from `GET /api/dashboard/overview`, `/risk-distribution`, `/transaction-trends?days=7`, `/recent-alerts`, and `/activity`.
  - Connect `src/services/notifications/realtime.ts` to `NEXT_PUBLIC_WS_URL` with `{ auth: { token } }` and listen for `alert:created` / `alert:updated` to refresh notifications and alert badges in real time.

- **Person 3 (`Customer-intelligence` — Onboarding, Devices & Behaviour):**
  - Wire `src/features/customer-intelligence/services/onboardingService.ts` to `POST /api/customers` and `GET /api/customers/:id`.
  - Wire `deviceService.ts` and `signatureService.ts` (with Web Crypto ECDSA P-256 keys from `utils/cryptoKeyStore.ts`) to `POST /api/devices/register` (sending **public key PEM only**) and `POST /api/devices/verify`.
  - Wire `behaviourTracker.ts` to `POST /api/behaviour/events` (never include password/keystroke/PIN/CVV fields) and `GET /api/behaviour/:customerId/analysis`.
  - Submit customer transactions via `POST /api/transactions` to receive real-time risk evaluations.

- **Person 4 (`Fraud-intelligence` — Network Graph, Transaction Monitoring & Cases):**
  - Wire `src/features/transaction-monitoring/services/transactionsApi.ts` to `GET /api/transactions`, `GET /api/transactions/:id`, and `GET /api/customers/:id/transactions`.
  - Wire `src/features/investigation/services/investigationApi.ts` to `GET /api/network/:customerId` (displaying `metadata.disclaimer` alongside the graph), `GET /api/alerts`, `PATCH /api/alerts/:id/acknowledge`, and `PATCH /api/alerts/:id/resolve`.
  - Wire `CaseManagementView.tsx` and `CaseDetailPanel.tsx` to `GET/POST/PATCH /api/cases`, `POST /api/cases/:id/notes`, and `POST /api/cases/:id/feedback`.

### Clean Git Merge Checklist (Into `main`)
1. Verify `server/.env`, `server/node_modules`, `server/dist`, and `.env.local` are ignored and untracked on every branch.
2. Merge `Backend` into `main` first (`server/` lives in its own isolated directory with zero file overlap against Next.js `src/`).
3. Merge `Frontend` into `main`, then merge `Customer-intelligence` and `Fraud-intelligence` into `main` (resolving any shared `src/services/api/*` or `package.json` diffs cleanly).
4. Run `npm run typecheck` at the repo root and `cd server && npx tsc --noEmit && npm run build` to verify both tiers compile cleanly.

---

## 9. Local Setup, Synthetic Demo Dataset & E2E Testing

### Quick Start
```powershell
cd server
Copy-Item .env.example .env
# Edit .env with your Neon DATABASE_URL (pooled) & DIRECT_URL (direct)
npm install
npm run prisma:generate
npm run prisma:push
npm run seed
npm run dev
```

### Seeded `[SYNTHETIC DEMO]` Credentials (`npm run seed`)
| Role | Email | Password |
| :--- | :--- | :--- |
| `ADMIN` | `admin@riskpulse.io` | `Password123!` |
| `INVESTIGATOR` | `investigator@riskpulse.io` | `Password123!` |
| `ANALYST` | `analyst@riskpulse.io` | `Password123!` |

### Seeded `[SYNTHETIC DEMO]` Customer Personas
- **`DEMO-CUST-001` (`Priya Nair`) & `DEMO-CUST-002` (`Vikram Menon`):** Normal low-risk retail customers with trusted devices, baseline behavioural events, and completed `LOW` risk transactions. `DEMO-CUST-001` includes an active ECDSA P-256 `DeviceSignature` (the seeder prints a ready-to-use `POST /api/devices/verify` challenge payload).
- **`DEMO-CUST-003` (`Arjun Verma`), `DEMO-CUST-004` (`Sneha Kulkarni`), `DEMO-CUST-005` (`Kabir Das`):** 3-account mule-ring cluster sharing device `fp-demo-mule-shared-device-99`, IP `103.45.88.210`, and beneficiary `MULE-ACC-889900`, linked via `AccountRelationship` edges for `GET /api/network/:customerId`.
- **`DEMO-CUST-006` (`Meera Krishnan`):** Compromised `CRITICAL` account (`95/100`) with Bengaluru -> Frankfurt impossible travel within 15 minutes, automated sub-100ms behavioural cadence, blocked INR 95,000 IMPS transfer, `OPEN` `FraudAlert`, and active case `CASE-2026-9001`.

### Automated End-to-End Verification
With `npm run dev` running in Terminal 1, run in Terminal 2:
```powershell
cd server
npm run verify:e2e
```
Validates `/api/health`, `/api/docs.json`, JWT login, Socket.IO handshake, customer creation, ECDSA P-256 device registration + signature verification, `LOW` vs. `HIGH`/`CRITICAL` scoring, live `alert:created` delivery, `/api/network/:id`, `/api/cases`, and `/api/dashboard/overview`.

---

## 10. Production Cloud Deployment Guide (Render + Neon + cron-job.org)

### 1. Neon PostgreSQL
1. Create a free Neon PostgreSQL project.
2. Copy the **Pooled** connection string (`-pooler` host, with `?sslmode=require&pgbouncer=true`) -> `DATABASE_URL`.
3. Copy the **Direct** connection string (`?sslmode=require`) -> `DIRECT_URL`.

### 2. Render Web Service (Free Tier)
Create a **Web Service** linked to this GitHub repository:
- **Branch:** `main` *(or `Backend` prior to merge)*
- **Root Directory:** `server`
- **Runtime:** `Node`
- **Build Command:** `npm install && npx prisma generate && npm run build`
- **Start Command:** `npm start`

#### Required Render Environment Variables
| Variable | Value |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon pooled URI (`...-pooler...neon.tech/neondb?sslmode=require&pgbouncer=true`) |
| `DIRECT_URL` | Neon direct URI (`...neon.tech/neondb?sslmode=require`) |
| `JWT_SECRET` | Cryptographically random 32+ char string (`openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | `1d` |
| `CORS_ORIGIN` | Comma-separated allowed frontend URLs (e.g. `https://riskpulse.vercel.app,http://localhost:3000`) |

*(Render injects `PORT` automatically.)*

### 3. Keep-Alive Cron (`cron-job.org`)
Render free-tier instances sleep after 15 minutes of inactivity. Configure a free job on [cron-job.org](https://cron-job.org) to send a `GET` request to `https://<your-render-service>.onrender.com/api/health` every **10 minutes**.
