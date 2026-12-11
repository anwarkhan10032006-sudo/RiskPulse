# RiskPulse — Real-Time Fraudulent Behaviour Detection & Investigation Platform

RiskPulse is an explainable, real-time financial fraud detection, customer intelligence, cross-account network analysis, and investigation case management platform. It integrates a **Next.js 16 + React 19** analyst workbench with a **Node.js + Express + TypeScript + Prisma + PostgreSQL + Socket.IO** backend engine.

---

## 1. Overview & Architectural Principles

1. **Explainable Multi-Signal Risk Indicators (Not Black-Box Verdicts):** Transactions receive a `0–100` risk score (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) paired with itemized `triggeredSignals` and human-readable `explanations` framed as probabilistic risk indicators—never standalone proof of fraud.
2. **Investigative Network Graphs (Not Standalone Proof):** Cross-account relationship graphs surface stored and dynamically discovered links across shared devices, IP addresses, and beneficiary accounts with an explicit `isStandaloneProofOfFraud: false` disclaimer.
3. **Privacy-First Telemetry & Cryptographic Device Identity:** Behavioural ingestion rejects sensitive fields (`password`, `keystroke`, `typedText`, `pin`, `cvv`), and device verification uses **ECDSA P-256 + SHA-256** (`publicKey` PEM only—private `CryptoKey` handles stay non-extractable on the client).
4. **Role-Based Access Control & Auditability:** Protected REST endpoints and Socket.IO connections enforce Bearer JWT authentication and RBAC (`ADMIN`, `INVESTIGATOR`, `ANALYST`), logging security-sensitive actions to `AuditLog`.

---

## 2. Technology Stack

### Frontend (Root `src/`)
- **Framework:** Next.js 16 (App Router), React 19, TypeScript (`strict: true`)
- **Styling & UI:** Tailwind CSS v4, Radix UI (`dialog`, `dropdown-menu`, `slot`), Lucide Icons, Recharts
- **Client Integration:** `zod`, `socket.io-client`, Web Crypto API (`ECDSA P-256`, `SHA-256`), MediaDevices API, IndexedDB, centralized `apiClient` (`src/services/api/client.ts`)

### Backend (`server/`)
- **Runtime & Framework:** Node.js, Express 4, TypeScript 5, `tsx`
- **Database & ORM:** PostgreSQL (Neon pooled `DATABASE_URL` + `DIRECT_URL`), Prisma 6 (`16` core models, `6` enums)
- **Security & Validation:** `helmet`, `cors`, `morgan`, `bcryptjs` (12 salt rounds), `jsonwebtoken` (Bearer JWT + RBAC), `zod`, Node `crypto.verify`
- **Real-Time & API Docs:** `socket.io` (JWT handshake), OpenAPI 3.0.3 + Swagger UI (`/api/docs`)

---

## 3. Integrated Capabilities Across All Four Modules

- **Core Frontend & Auth (`Frontend` – Person 1):**
  - `/login`, `/register`, `/forgot-password` with Zod validation, live backend health indicator, Bearer JWT storage, and role context (`Admin`, `Investigator`, `Analyst`).
  - `/dashboard`: Real-time KPIs, overall risk index, detection stats, Recharts trends & distribution charts, recent alerts, and recent cases.
  - `/customers` & `/customers/[id]`: Searchable, filterable, sortable directory, quick-inspect drawer, explainable risk indicators, and activity timeline.
  - `/notifications`: Priority/read filtering, acknowledge/resolve actions (RBAC-enforced), and live Socket.IO alert updates (`alert:created`, `alert:updated`).
  - `/reports`: Date-range (`7d`, `30d`, `90d`) & risk filtering, charts, customer risk table, and CSV/JSON export.
  - `/profile` & `/settings`: Profile/password validation forms, notification/table preferences, and Admin governance view.
- **Customer Intelligence & Security (`Customer-intelligence` – Person 3, `/customer-intelligence`):**
  - Customer onboarding (`POST /api/customers`) with Zod validation, file type/size checks, client `SHA-256` document digest, verification progress, and suspicious onboarding indicators.
  - Customer information updates (`PATCH /api/customers/:id`, RBAC-protected).
  - Non-invasive permitted device intelligence (`GET /api/devices/:customerId`, `POST /api/devices/register`) & real client **Web Crypto ECDSA P-256** non-extractable keys stored in IndexedDB with server-side DER signature verification (`POST /api/devices/verify`).
  - Consent-based camera face presence detection, prototype heuristic liveness & static-frame presentation checks, and Manual Verification Fallback (explicitly distinguishing presence from automated identity recognition).
  - Privacy-safe behavioural telemetry (`POST /api/behaviour/events`, `GET /api/behaviour/:customerId/analysis`), drift charts, and multi-signal Account Takeover (ATO) correlation exporting `CustomerIntelligenceSignalSummary` for Person 4.
- **Fraud Intelligence & Investigation (`Fraud-intelligence` – Person 4, `/fraud-intelligence`):**
  - Live transaction monitoring (`GET /api/transactions`, `GET /api/transactions/:id`) with risk indicators and detail drawer.
  - Case management (`GET/PATCH /api/cases`, `POST /api/cases/:id/notes`, `POST /api/cases/:id/feedback`) enriched with Person 3's `CustomerIntelligenceSignalSummary`.
  - Cross-account linkage & interactive fraud network graph (`GET /api/network/:customerId`).
  - Verification recommendations, mule cluster analysis, attack replay timeline, and AI Investigation Copilot (with clearly labelled synthetic/local fallback where backend endpoints are absent).

---

## 4. Environment Configuration

### Root Frontend (`.env.local` from `.env.example`)
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api
NEXT_PUBLIC_WS_URL=http://localhost:5000
NEXT_PUBLIC_ENABLE_DEMO_DATA=true
```
- `NEXT_PUBLIC_ENABLE_DEMO_DATA=true` enables clearly labelled `Synthetic Demo Data` fallback when the backend is unreachable (never hiding `400/401/403/404/409` backend responses).

### Backend (`server/.env` from `server/.env.example`)
```env
PORT=5000
NODE_ENV=development
DATABASE_URL="postgresql://USER:PASSWORD@HOST/neondb?sslmode=require&pgbouncer=true"
DIRECT_URL="postgresql://USER:PASSWORD@HOST/neondb?sslmode=require"
JWT_SECRET="replace-with-a-strong-32-plus-char-secret-key"
JWT_EXPIRES_IN="1d"
CORS_ORIGIN="http://localhost:3000,http://localhost:5173"
```

---

## 5. Local Development, Database & Seed Setup

### 1. Start the Backend & PostgreSQL (`server/`)
```bash
cd server
cp .env.example .env
# Set DATABASE_URL and DIRECT_URL for PostgreSQL / Neon
npm install
npm run prisma:generate
npm run prisma:push
npm run seed
npm run dev
```
- Health Check: `http://localhost:5000/api/health`
- Interactive Swagger UI: `http://localhost:5000/api/docs`
- OpenAPI 3.0.3 JSON: `http://localhost:5000/api/docs.json`

### 2. Start the Frontend (repo root)
```bash
npm install
cp .env.example .env.local
npm run dev
```
Open `http://localhost:3000` in your browser.

### Seeded Staff Demo Credentials (`npm run seed`)
| Role | Email | Password |
| :--- | :--- | :--- |
| `ADMIN` | `admin@riskpulse.io` | `Password123!` |
| `INVESTIGATOR` | `investigator@riskpulse.io` | `Password123!` |
| `ANALYST` | `analyst@riskpulse.io` | `Password123!` |

Seeded `[SYNTHETIC DEMO]` customer personas include normal retail users (`DEMO-CUST-001`, `DEMO-CUST-002`), a 3-node mule-ring cluster (`DEMO-CUST-003`..`005`), and a `CRITICAL` impossible-travel takeover (`DEMO-CUST-006` with active case `CASE-2026-9001`).

---

## 6. Backend API & Socket.IO Reference

All protected routes require `Authorization: Bearer <token>`.

- **System:** `GET /api/health`, `GET /api/docs`, `GET /api/docs.json`
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- **Customers:** `POST /api/customers`, `GET /api/customers`, `GET /api/customers/:id`, `PATCH /api/customers/:id` (`ADMIN`, `INVESTIGATOR`), `GET /api/customers/:id/activity`, `GET /api/customers/:id/risk`, `GET /api/customers/:id/transactions`, `POST /api/customers/:id/beneficiaries`
- **Devices & Signatures:** `POST /api/devices/register`, `POST /api/devices/verify`, `GET /api/devices/:customerId`, `GET /api/devices/:deviceId/activity`
- **Behaviour:** `POST /api/behaviour/events`, `GET /api/behaviour/:customerId`, `GET /api/behaviour/:customerId/analysis`
- **Transactions:** `POST /api/transactions`, `GET /api/transactions`, `GET /api/transactions/:id`
- **Alerts:** `GET /api/alerts`, `GET /api/alerts/history`, `GET /api/alerts/:id`, `PATCH /api/alerts/:id/acknowledge` (`ADMIN`, `INVESTIGATOR`, `ANALYST`), `PATCH /api/alerts/:id/resolve` (`ADMIN`, `INVESTIGATOR`)
- **Network & Cases:** `GET /api/network/:customerId`, `GET /api/cases`, `POST /api/cases`, `GET /api/cases/:id`, `PATCH /api/cases/:id` (`ADMIN`, `INVESTIGATOR`), `POST /api/cases/:id/notes`, `POST /api/cases/:id/feedback` (`ADMIN`, `INVESTIGATOR`)
- **Dashboard:** `GET /api/dashboard/overview`, `GET /api/dashboard/risk-distribution`, `GET /api/dashboard/transaction-trends`, `GET /api/dashboard/recent-alerts`, `GET /api/dashboard/activity`
- **Socket.IO:** Connect to `NEXT_PUBLIC_WS_URL` (`auth: { token }`) for `socket:connected`, `alert:created`, and `alert:updated`.

---

## 7. Verification & Testing Commands

### Frontend (repo root)
```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm run build       # next build
```
Run Person 3 unit tests (including real Web Crypto ECDSA P-256 + Node DER verification):
```bash
node --import ./src/features/customer-intelligence/__tests__/registerAlias.mjs --test src/features/customer-intelligence/__tests__/customerIntel.test.ts
```

### Backend (`server/`)
```bash
cd server
npx tsc --noEmit
npm run build
npm run verify:e2e   # Requires running backend + seeded PostgreSQL
```

---

## 8. Documentation Index
- [FRONTEND_ARCHITECTURE.md](./FRONTEND_ARCHITECTURE.md)
- [INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md)
- [DEVELOPMENT_PROGRESS.md](./DEVELOPMENT_PROGRESS.md)
- [server/README.md](./server/README.md)
- [src/features/customer-intelligence/README.md](./src/features/customer-intelligence/README.md)
