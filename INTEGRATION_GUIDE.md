# RiskPulse Team Integration Guide

This guide defines how Persons 1, 2, 3, and 4 integrate across the shared RiskPulse frontend.

## 1. Rules for All Frontend Contributors (Persons 3 & 4)
1. **Use the shared `AppShell`.** Render all workspace routes under `src/app/(workspace)/layout.tsx`.
2. **Use shared UI primitives and RiskPulse tokens.** Import from `@/components/ui/*` and `@/components/shared/*`.
3. **Use the centralised API client.** Import `apiClient` from `@/services/api/client` (automatically attaches `Authorization: Bearer <token>` and unwraps Person 2's `{ success, data }` envelope). Never hardcode backend URLs or persist tokens in `localStorage`.
4. **Explainable risk indicators only.** Display scores and signals as risk indicators with explanations rather than unverified proof of fraud.

## 2. Person 2 (Backend) Integrated Endpoints (`http://localhost:5000/api`)
Integrated in `src/services/api/client.ts`, `src/services/auth/index.ts`, `src/services/api/riskpulse.ts`, and `src/services/notifications/realtime.ts`:
- **Health:** `GET /health`
- **Auth (Bearer JWT):** `POST /auth/login`, `POST /auth/register`, `GET /auth/me`
  *(Note: `/auth/forgot-password`, `PATCH /auth/profile`, and `POST /auth/change-password` are not yet implemented on `origin/Backend`.)*
- **Dashboard & Reports:** `GET /dashboard/overview`, `GET /dashboard/risk-distribution`, `GET /dashboard/transaction-trends?days=7|30|90`, `GET /dashboard/recent-alerts`, `GET /dashboard/activity`
- **Customers:** `GET /customers`, `GET /customers/:id`, `GET /customers/:id/activity`, `GET /customers/:id/risk`
- **Alerts & Cases:** `GET /alerts`, `GET /alerts/history`, `PATCH /alerts/:id/acknowledge`, `PATCH /alerts/:id/resolve`, `GET /cases`
- **Real-Time Socket.IO:** Connects to `NEXT_PUBLIC_WS_URL` (`http://localhost:5000`) with `{ auth: { token } }` and listens for `alert:created` and `alert:updated`.

## 3. Person 3 (Customer Intelligence & Security) Integration Slot
- **Feature Directory:** `src/features/customer-intelligence/` (ready on `origin/Customer-intelligence`)
- **Route Host:** `src/app/(workspace)/customer-intelligence/page.tsx`
- **Deep-Link Query Param:** `?customerId=<id>` (wired from `/customers`, `/customers/[id]`, and `/fraud-intelligence`).

## 4. Person 4 (Fraud Intelligence & Investigation) Integration Slot
- **Feature Directories:** `src/features/transaction-monitoring/` and `src/features/investigation/` (ready on `origin/Fraud-intelligence`)
- **Route Host:** `src/app/(workspace)/fraud-intelligence/page.tsx`
- **Deep-Link Query Params:** `?investigationId=<caseId>&customerId=<id>` (wired from `/dashboard`, `/customers`, `/customers/[id]`, `/notifications`, and `/customer-intelligence`).
