# RiskPulse
AI-Powered Fraudulent Behaviour Detection System

## Overview
RiskPulse is an enterprise financial fraud monitoring and investigation frontend built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Radix/shadcn-style UI primitives, Recharts, Zod, and Lucide React.

## Implemented Capabilities (Frontend Branch)
- **Authentication & Role Context:** `/login`, `/register`, `/forgot-password` with Zod validation, password visibility toggle, loading/error states, and `Admin` / `Investigator` / `Analyst` role preview & session handling.
- **Main Dashboard (`/dashboard`):** Monitored customers & transactions KPIs, suspicious activity and critical/high alert metrics, overall risk index overview, fraud detection statistics, Recharts transaction trends & risk distribution charts, recent alerts, and recent investigation activities.
- **Customer Overview (`/customers`, `/customers/[id]`):** Searchable, filterable, and sortable customer risk directory, quick-inspect slide-over drawer, full explainable risk indicator profile, recent activity timeline, and cross-links to Person 3 & Person 4 modules.
- **Notifications Centre (`/notifications`):** Priority filtering (`critical`, `high`, `medium`, `low`), read/unread management, Socket.IO readiness indicator, and direct customer/investigation navigation.
- **Reports & Analytics (`/reports`):** Date-range (`7d`, `30d`, `90d`) & risk-tier filtering, Recharts transaction analysis, suspicious trends & risk distribution charts, customer risk report table, and live CSV/JSON export.
- **Profile & Settings (`/profile`, `/settings`):** Profile editing, password change validation, notification/app preferences, logout, and role-gated admin governance view.
- **Module Integration Hosts:** `/customer-intelligence` (Person 3) and `/fraud-intelligence` (Person 4) preserving `?customerId=` and `?investigationId=` context handoffs.

## Getting Started

### Prerequisites
- Node.js 20+ (verified on Node `v24.13.0`)
- npm 10+ (verified on npm `11.6.2`)

### Installation & Local Run
```bash
npm install
cp .env.example .env.local
npm run dev
```

### Environment Variables (`.env.example`)
- `NEXT_PUBLIC_API_BASE_URL` — Base REST URL for Person 2's backend (no trailing slash).
- `NEXT_PUBLIC_WS_URL` — Optional Socket.IO endpoint for live alerts.
- `NEXT_PUBLIC_ENABLE_DEMO_DATA` — Enables clearly labelled synthetic demo fallback (`Synthetic Demo Data` badge) when backend APIs are unreachable.

### Verification Scripts
- `npm run typecheck` — TypeScript check (`tsc --noEmit`)
- `npm run lint` — ESLint (`eslint .`)
- `npm run build` — Production build (`next build`)

## Hackathon Demonstration Workflow
1. Open `/login` and sign in (choose `Investigator` or `Admin` role context).
2. Review KPIs, Recharts trends, and prioritized alerts on `/dashboard`.
3. Search or filter monitored customers on `/customers` (or via the top bar global search) and open a high-risk customer such as `CUST-1042` (`/customers/CUST-1042`) to inspect supporting risk indicators and activity.
4. Open `/notifications` to triage alerts by severity and navigate into `/fraud-intelligence?investigationId=...&customerId=...` or `/customer-intelligence?customerId=...`.
5. Visit `/reports` to filter analytics by date range and export CSV/JSON reports, then inspect `/profile` and `/settings` across roles.

## Known Dependencies & Limitations
- Person 2 (`origin/Backend`), Person 3 (`origin/Customer-intelligence`), and Person 4 (`origin/Fraud-intelligence`) branches currently contain only the initial commit.
- Until those branches and backend APIs are connected, workspace metrics use clearly labelled synthetic demo data in `src/data/mock/`, and `/customer-intelligence` and `/fraud-intelligence` display integration host views rather than duplicating teammate business logic.

## Documentation
- [FRONTEND_ARCHITECTURE.md](./FRONTEND_ARCHITECTURE.md)
- [INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md)
- [DEVELOPMENT_PROGRESS.md](./DEVELOPMENT_PROGRESS.md)
