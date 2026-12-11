# RiskPulse Team Integration Guide

This guide documents the unified RiskPulse integration across Persons 1, 2, 3, and 4 on the `Frontend` branch.

## 1. Shared Frontend Architecture (Person 1)
- All workspace routes render under `src/app/(workspace)/layout.tsx` (`AppShell`, `Sidebar`, `TopNav`, `AuthContext`).
- Central HTTP client (`src/services/api/client.ts`) attaches `Authorization: Bearer <token>`, unwraps Person 2's `{ success, data }` envelopes, and only triggers synthetic fallback on network/unavailability errors (never hiding `400/401/403/404/409`).
- Real-time alerts (`src/services/notifications/realtime.ts`) connect via `socket.io-client` to `NEXT_PUBLIC_WS_URL` using `{ auth: { token } }`.

## 2. Backend Integration (Person 2 · `http://localhost:5000/api`)
- **Auth & Health:** `GET /health`, `POST /auth/login`, `POST /auth/register`, `GET /auth/me`
- **Dashboard & Reports:** `GET /dashboard/overview`, `/risk-distribution`, `/transaction-trends`, `/recent-alerts`, `/activity`
- **Customers & Devices:** `GET/POST /customers`, `GET/PATCH /customers/:id`, `GET /customers/:id/activity`, `GET /customers/:id/risk`, `GET /devices/:customerId`, `POST /devices/register`, `POST /devices/verify`
- **Behaviour:** `POST /behaviour/events`, `GET /behaviour/:customerId`, `GET /behaviour/:customerId/analysis`
- **Alerts, Cases, Transactions & Network:** `GET /alerts`, `GET /alerts/history`, `PATCH /alerts/:id/acknowledge`, `PATCH /alerts/:id/resolve`, `GET /cases`, `GET/PATCH /cases/:id`, `POST /cases/:id/notes`, `GET /transactions`, `GET /transactions/:id`, `GET /network/:customerId`

## 3. Customer Intelligence & Security (Person 3)
- **Feature Directory:** `src/features/customer-intelligence/`
- **Mounted Route:** `/customer-intelligence?customerId=<id>` (`src/app/(workspace)/customer-intelligence/page.tsx`)
- **Backend Wiring:** Onboarding (`POST /customers`), profile edits (`PATCH /customers/:id`), permitted devices & PEM ECDSA P-256 public key registration (`POST /devices/register`), DER ECDSA P-256 signature verification (`POST /devices/verify`), and privacy-safe behavioural events (`POST /behaviour/events`). Client-only biometrics/liveness remains clearly labelled as local prototype/manual fallback.

## 4. Fraud Intelligence & Investigation (Person 4)
- **Feature Directories:** `src/features/transaction-monitoring/` and `src/features/investigation/`
- **Mounted Route:** `/fraud-intelligence?investigationId=<caseId>&customerId=<id>` (`src/app/(workspace)/fraud-intelligence/page.tsx`)
- **Backend Wiring:** Live monitored transactions (`GET /transactions`, `/transactions/:id`), case management (`GET /cases`, `/cases/:id`, `PATCH /cases/:id`, `POST /cases/:id/notes`), cross-account network graph (`GET /network/:customerId`), and Person 3's `getCustomerIntelligenceSignalSummary(customerId)`. Recommendations, replay, mules, and copilot preserve clearly labelled synthetic fallback until backend endpoints exist.
