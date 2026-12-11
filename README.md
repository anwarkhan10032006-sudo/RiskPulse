# RiskPulse — Real-Time Fraudulent Behaviour Detection & Investigation Platform

RiskPulse is a full-stack financial fraud monitoring, behavioural intelligence, cryptographic device assurance, cross-account network analysis, and investigation case management platform built with **Next.js 16 (App Router)** in `client/` and **Node.js + Express + TypeScript + Prisma + Neon PostgreSQL + Socket.IO** in `server/`.

For a deep-dive technical walkthrough of how every feature works and step-by-step UI + API testing recipes, see **[`about_features.md`](./about_features.md)**.

---

## 1. System Overview & Full-Stack Architecture

```text
+------------------------------------------------------------------------------+
|                   Next.js 16 + React 19 Client (client/ :3000)               |
|  Collapsible Executive Shell · Live Socket.IO Indicator · Recharts Analytics |
|  client/src/lib/apiClient.ts (Bearer JWT) · client/src/lib/socket.ts         |
+--------------------------------------+---------------------------------------+
                                       |
               REST (/api/*)           |           Socket.IO (JWT Handshake)
               Authorization: Bearer   |           alert:created / alert:updated
                                       v
+------------------------------------------------------------------------------+
|               Express + TypeScript + Socket.IO API (server/ :5000)           |
|                                                                              |
|  Security Layer: Helmet (scoped Swagger CSP), CORS, Morgan, JWT + RBAC, Zod |
|  Domain Routers: Auth, Customers, Devices, Behaviour, Transactions, Alerts,  |
|                  Network, Mules, Risk Engine, Simulator, Audit, Analytics,   |
|                  Cases, Copilot, Dashboard, OpenAPI Docs                     |
|  Risk Engine:    weights.config.ts · signals.ts · anomaly.detector.ts        |
|                  -> scorer.ts (0–100 score + RiskAssessment + FraudAlert)    |
+--------------------------------------|---------------------------------------+
                                       | Prisma ORM (Pooled Runtime + Direct DDL)
                                       v
+------------------------------------------------------------------------------+
|                      Neon PostgreSQL (16 Relational Models)                  |
+------------------------------------------------------------------------------+
```

### Core Engineering Principles
- **Explainable Risk Indicators:** Every transaction score (`0–100`) stores itemized `triggeredSignals` and human-readable `explanations` explicitly framed as probabilistic indicators—not standalone proof of fraud.
- **Privacy-First Behavioural Telemetry:** Zod recursive validation rejects sensitive keys (`password`, `keystroke`, `typedText`, `pin`, `cvv`) before persistence.
- **Public-Key-Only Cryptographic Verification:** Device challenge verification uses Node `crypto.verify` (SHA-256 ECDSA P-256 / RSA) storing PEM public keys only—never private keys.
- **RBAC & Immutable Audit Trail:** All protected endpoints and WebSocket connections require JWT authentication (`ADMIN`, `INVESTIGATOR`, `ANALYST`), recording key operations in `AuditLog`.

---

## 2. Unified Directory Structure

```text
RiskPulse/
├── client/                              # Next.js 16 + React 19 Frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/                  # /login, /register, /forgot-password
│   │   │   └── (workspace)/             # /dashboard, /customers, /customers/[id],
│   │   │                                # /notifications, /reports, /customer-intelligence,
│   │   │                                # /fraud-intelligence, /fraud-network, /money-mule,
│   │   │                                # /copilot, /simulator, /analytics, /audit-compliance,
│   │   │                                # /profile, /settings
│   │   ├── components/                  # layout/ (AppShell, Sidebar, TopNav), shared/, ui/
│   │   ├── config/                      # env.ts, navigation.ts
│   │   ├── features/
│   │   │   ├── alerts/                  # Alert APIs + real-time exports
│   │   │   ├── auth/                    # AuthContext + authService
│   │   │   ├── cases/                   # CaseManagementView, CaseDetailPanel, useCases
│   │   │   ├── customer-intelligence/   # Onboarding, ECDSA devices, biometrics, behaviour/ATO
│   │   │   ├── dashboard/               # KpiCard, DashboardCharts, ReportsCharts
│   │   │   ├── fraud-intelligence/      # Workbench, network, mules, linkage, replay, copilot
│   │   │   ├── simulator/               # AttackSimulatorView
│   │   │   └── transaction-monitoring/  # Live transaction ledger & detail drawer
│   │   ├── hooks/
│   │   ├── lib/
│   │   │   ├── apiClient.ts             # Centralized Bearer JWT HTTP client + 401 handling
│   │   │   ├── socket.ts                # Centralized Socket.IO client (NEXT_PUBLIC_SOCKET_URL)
│   │   │   └── utils.ts
│   │   ├── services/api/riskpulse.ts    # Domain API mappers & calls
│   │   └── types/
│   ├── .env.example
│   ├── next.config.ts
│   ├── package.json
│   └── tsconfig.json
├── server/                              # Express + Prisma + Socket.IO Backend
│   ├── prisma/
│   │   ├── schema.prisma                # 16 PostgreSQL models, 6 enums, Neon pooling
│   │   └── seed.ts                      # Optional manual dev seeder (never auto-run)
│   ├── scripts/
│   │   ├── verify-e2e.ts                # 34-check full-feature REST + Socket.IO E2E suite
│   │   └── verify-advanced-platform.ts
│   ├── src/
│   │   ├── config/                      # env.ts, prisma.ts
│   │   ├── controllers/                 # Modular HTTP controllers
│   │   ├── docs/openapi.ts              # OpenAPI 3.0.3 JSON & Swagger UI (/api/docs)
│   │   ├── middleware/                  # auth, error, validate
│   │   ├── risk-engine/                 # weights.config, signals, anomaly.detector, scorer
│   │   ├── routes/                      # Express domain routers mounted under /api
│   │   ├── services/                    # Prisma transactions & business logic
│   │   ├── sockets/alert.socket.ts      # JWT handshake + alerts/role rooms
│   │   ├── types/shared.ts              # Standalone DTOs & API response envelopes
│   │   ├── utils/                       # ApiError, jwt
│   │   ├── validators/                  # Zod schemas & privacy guards
│   │   ├── app.ts                       # Express app (GET /, /api, Helmet, CORS, errors)
│   │   └── server.ts                    # HTTP + Socket.IO bootstrap & graceful shutdown
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── .gitignore                           # Ignores all .env* (except .env.example), builds, deps
├── package.json                         # Root convenience scripts (dev/build/typecheck)
├── README.md
└── about_features.md
```

---

## 3. Tech Stack & Security Controls

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`client/`)** | Next.js 16.5 (Turbopack), React 19, TypeScript, Tailwind CSS v4, Radix UI, Recharts, Lucide Icons, Zod, `socket.io-client` |
| **Backend (`server/`)** | Node.js >= 20.9, Express 4, TypeScript 5 (`strict`), Prisma 6, Neon PostgreSQL, Socket.IO 4, Zod |
| **Security Controls** | Helmet HTTP headers (with route-scoped CSP on `/api/docs`), strict CORS allowlist, `bcryptjs` (12 salt rounds), Bearer JWT + RBAC (`ADMIN`, `INVESTIGATOR`, `ANALYST`), ECDSA P-256 / RSA `crypto.verify` (public keys only), recursive sensitive-key rejection (`password`/`keystroke`/`typedText`/`pin`/`cvv`), `AuditLog` tracking |

---

## 4. Local Development Setup & Environment Variables

### 1. Configure Environment Files

**Backend (`server/.env`)** — copy from `server/.env.example`:
```env
PORT=5000
NODE_ENV=development
DATABASE_URL="postgresql://user:pass@ep-your-project-pooler.region.aws.neon.tech/neondb?sslmode=require&pgbouncer=true"
DIRECT_URL="postgresql://user:pass@ep-your-project.region.aws.neon.tech/neondb?sslmode=require"
JWT_SECRET="replace-with-a-strong-32-plus-char-secret-key"
JWT_EXPIRES_IN="1d"
CORS_ORIGIN="http://localhost:3000"
```

**Frontend (`client/.env.local`)** — copy from `client/.env.example`:
```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
```

### 2. Install Dependencies & Sync Database
```bash
# From RiskPulse/ repository root
npm run install:all

# Generate Prisma Client and push schema to Neon PostgreSQL
cd server
npm run prisma:generate
npm run prisma:push
```

### 3. Start Both Servers (One Command or Separate Terminals)
```bash
# One-command startup (runs Express API :5000 + Next.js client :3000 concurrently)
npm run dev
```
Or run them in two separate terminals:
```bash
# Terminal 1 — Express + Socket.IO API (http://localhost:5000)
npm run dev:server

# Terminal 2 — Next.js Frontend (http://localhost:3000)
npm run dev:client
```

### 4. Root Convenience Scripts
| Script | Action |
| :--- | :--- |
| `npm run dev` | Starts both `server/` (`:5000`) and `client/` (`:3000`) concurrently |
| `npm run install:all` | Installs dependencies in both `client/` and `server/` |
| `npm run dev:server` | Starts backend dev server (`tsx watch src/server.ts`) |
| `npm run dev:client` | Starts Next.js frontend dev server on port `3000` |
| `npm run build:server` | Compiles backend TypeScript to `server/dist/` |
| `npm run build:client` | Builds optimized Next.js production bundle |
| `npm run typecheck:server` | Runs `tsc --noEmit` inside `server/` |
| `npm run typecheck:client` | Runs `tsc --noEmit` inside `client/` |

*(Optional: to reset and populate the 5-record starter dataset + 3 role accounts, run `npm run seed:server`. The seeder never executes automatically on `build` or `start`.)*

### 5. Role-Separated Login Portals & Starter Accounts
Visit `http://localhost:3000/login` and select the matching portal tab (**Admin**, **Investigator**, or **Analyst**):

| Portal Tab | Role | Email | Password |
| :--- | :--- | :--- | :--- |
| **Admin Portal** | `ADMIN` | `admin@riskpulse.io` | `Admin@12345` |
| **Investigator Portal** | `INVESTIGATOR` | `investigator@riskpulse.io` | `Invest@12345` |
| **Analyst Portal** | `ANALYST` | `analyst@riskpulse.io` | `Analyst@12345` |

The starter dataset seeds strictly **5 customers** (`CUST-001`..`CUST-005`), **5 transactions**, **5 risk assessments**, **2 active alerts** (`HIGH` & `CRITICAL`), **2 investigation cases** (`CASE-2026-1001`, `CASE-2026-1002`), and linked cross-account relationships across `CUST-003`, `CUST-004`, and `CUST-005`.

---

## 5. REST API & Socket.IO Reference

- **Root Status:** `GET http://localhost:5000/`
- **Health Check:** `GET http://localhost:5000/api/health`
- **Interactive Swagger UI:** `GET http://localhost:5000/api/docs`
- **OpenAPI 3.0.3 JSON:** `GET http://localhost:5000/api/docs.json`

### Core Endpoint Summary

| Domain | Endpoints | Auth / RBAC |
| :--- | :--- | :--- |
| **System & Docs** | `GET /`, `GET /api/health`, `GET /api/docs`, `GET /api/docs.json` | Public |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Register/Login Public; `/me` JWT |
| **Customers** | `POST/GET /api/customers`, `GET/PATCH /api/customers/:id`, `GET /api/customers/:id/activity`, `/risk`, `/transactions`, `POST /api/customers/:id/beneficiaries` | JWT (`PATCH` requires `ADMIN`/`INVESTIGATOR`) |
| **Devices** | `POST /api/devices/register`, `POST /api/devices/verify`, `GET /api/devices/:customerId`, `GET /api/devices/:deviceId/activity` | JWT |
| **Behaviour** | `POST /api/behaviour/events`, `GET /api/behaviour/:customerId`, `GET /api/behaviour/:customerId/analysis` | JWT |
| **Transactions** | `POST/GET /api/transactions`, `GET /api/transactions/:id` | JWT |
| **Alerts** | `GET /api/alerts`, `GET /api/alerts/history`, `GET /api/alerts/:id`, `PATCH /api/alerts/:id/acknowledge`, `PATCH /api/alerts/:id/resolve` | JWT (`resolve` requires `ADMIN`/`INVESTIGATOR`) |
| **Network & Mules** | `GET /api/network/:customerId`, `GET /api/mules/*` | JWT |
| **Cases** | `GET/POST /api/cases`, `GET/PATCH /api/cases/:id`, `POST /api/cases/:id/notes`, `POST /api/cases/:id/feedback` | JWT (`PATCH`/feedback require `ADMIN`/`INVESTIGATOR`) |
| **Dashboard & Platform** | `GET /api/dashboard/overview`, `/risk-distribution`, `/transaction-trends`, `/recent-alerts`, `/activity`, plus `/api/analytics`, `/api/audit`, `/api/copilot`, `/api/risk-engine`, `/api/simulator` | JWT |

### Socket.IO Events (`NEXT_PUBLIC_SOCKET_URL`)
Connect with `{ auth: { token: jwtToken } }`:
- `socket:connected`: Confirms rooms joined (`alerts`, `role:<ROLE>`).
- `alert:created`: Emitted in real time when a transaction scores `>= 60`.
- `alert:updated`: Emitted when an alert is acknowledged or resolved.

---

## 6. Cloud Deployment Guide (Neon + Render + Vercel)

### 1. Database — Neon PostgreSQL
1. Create a Neon project and copy both the **Pooled** (`-pooler` + `?sslmode=require&pgbouncer=true`) and **Direct** (`?sslmode=require`) URIs.
2. Push schema from your machine once: `cd server && npm run prisma:push`.

### 2. Backend — Render Web Service (Free Tier)
- **Root Directory:** `server`
- **Runtime:** `Node`
- **Build Command:** `npm install && npx prisma generate && npm run build`
- **Start Command:** `npm start`
- **Environment Variables:** `NODE_ENV=production`, `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` (32+ random chars), `JWT_EXPIRES_IN=1d`, `CORS_ORIGIN=https://<your-client-domain>`

### 3. Frontend — Vercel (or Render Static/Web Service)
- **Root Directory:** `client`
- **Framework Preset:** `Next.js`
- **Build Command:** `npm run build`
- **Environment Variables:**
  - `NEXT_PUBLIC_API_URL=https://<your-render-backend>.onrender.com/api`
  - `NEXT_PUBLIC_SOCKET_URL=https://<your-render-backend>.onrender.com`

### 4. Keep-Alive Cron (`cron-job.org`)
To keep Render's free tier warm during live sessions, configure a free cron job at [cron-job.org](https://cron-job.org) sending `GET https://<your-render-backend>.onrender.com/api/health` every **10 minutes**.
