# RiskPulse Team Integration Guide

This guide defines how Persons 2, 3, and 4 integrate with the shared frontend owned by Person 1.

## 1. Rules for All Frontend Contributors (Persons 3 & 4)
1. **Use the shared `AppShell`.** Render all workspace routes under `src/app/(workspace)/layout.tsx`.
2. **Use shared UI primitives and RiskPulse tokens.** Import from `@/components/ui/*` and `@/components/shared/*`.
3. **Use the centralised API client.** Import `apiClient` from `@/services/api/client`; never hardcode backend URLs or store secret tokens in `localStorage`.
4. **Explainable risk indicators only.** Display scores and signals as risk indicators with explanations rather than unverified proof of fraud.

## 2. Person 2 (Backend) API Contracts Needed
Expected REST endpoints consumed by `src/services/api/riskpulse.ts` and `src/services/auth/index.ts`:
- `POST /auth/login`, `POST /auth/register`, `POST /auth/forgot-password`, `POST /auth/logout`, `PATCH /auth/profile`, `POST /auth/change-password`
- `GET /dashboard/overview` → `DashboardOverviewData`
- `GET /customers` → `CustomerSummary[]`
- `GET /customers/:id` → `CustomerSummary`
- `GET /notifications` → `AlertItem[]`, `PATCH /notifications/:id` → `{ status }`
- `GET /reports/summary?range=7d|30d|90d` → `ReportSummaryData`
- Optional Socket.IO gateway at `NEXT_PUBLIC_WS_URL` (status tracked in `src/services/notifications/realtime.ts`).

## 3. Person 3 (Customer Intelligence & Security) Integration Slot
- **Feature Directory:** `src/features/customer-intelligence/`
- **Route Host:** `src/app/(workspace)/customer-intelligence/page.tsx`
- **Deep-Link Query Param:** `?customerId=<id>` (already wired from `/customers` and `/customers/[id]`).

## 4. Person 4 (Fraud Intelligence & Investigation) Integration Slot
- **Feature Directories:** `src/features/transaction-monitoring/` and `src/features/investigation/`
- **Route Host:** `src/app/(workspace)/fraud-intelligence/page.tsx`
- **Deep-Link Query Params:** `?investigationId=<caseId>&customerId=<id>` (already wired from `/dashboard`, `/customers`, `/customers/[id]`, and `/notifications`).
