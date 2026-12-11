# RiskPulse Backend (`server/`)

Explainable, real-time AI/statistical fraudulent behaviour detection platform backend built with **Node.js, Express, TypeScript, PostgreSQL (Neon), Prisma, Zod, JWT + RBAC, and Socket.IO**.

---

## 1. Architecture & Directory Structure

```text
server/
├── prisma/
│   ├── schema.prisma           # 16 core entities + PostgreSQL Neon pooling support
│   └── seed.ts                 # Idempotent [SYNTHETIC DEMO] dataset & ECDSA P-256 seeder
├── scripts/
│   └── verify-e2e.ts           # Automated REST + live Socket.IO E2E verifier
├── src/
│   ├── config/
│   │   ├── env.ts              # Zod environment validation
│   │   └── prisma.ts           # Singleton PrismaClient
│   ├── controllers/            # HTTP request/response handlers
│   ├── docs/
│   │   └── openapi.ts          # OpenAPI 3.0.3 spec & interactive Swagger UI HTML
│   ├── middleware/
│   │   ├── auth.middleware.ts  # Bearer JWT authentication + RBAC (ADMIN/INVESTIGATOR/ANALYST)
│   │   ├── error.middleware.ts # Standardized { success: false, message, errors? } handler
│   │   └── validate.middleware.ts
│   ├── risk-engine/
│   │   ├── weights.config.ts   # Configurable signal caps, thresholds, 0-100 classifier
│   │   ├── signals.ts          # Velocity, amount, device, IP, Haversine location, context
│   │   ├── anomaly.detector.ts # Isolated Z-score statistical outlier detector
│   │   └── scorer.ts           # Orchestrator -> RiskAssessment + FraudAlert + Socket.IO emit
│   ├── routes/                 # Modular Express routers mounted under /api
│   ├── services/               # Business logic & Prisma transactions
│   ├── sockets/
│   │   └── alert.socket.ts     # JWT-authenticated Socket.IO rooms & real-time broadcasts
│   ├── types/
│   │   └── shared.ts           # Standalone DTOs, enums, and API envelopes for all teammates
│   ├── utils/
│   ├── validators/             # Zod request schemas & privacy guards
│   ├── app.ts                  # Express app, Helmet, CORS, Morgan
│   └── server.ts               # HTTP + Socket.IO bootstrap & graceful shutdown
├── .env.example
├── package.json
└── tsconfig.json
```

---

## 2. Local Setup & Neon PostgreSQL Configuration

1. **Install dependencies:**
   ```bash
   cd server
   npm install
   ```
2. **Configure `.env`:**
   ```bash
   cp .env.example .env
   ```
   Populate `DATABASE_URL` (Neon **pooled** connection string with `-pooler` host and `?sslmode=require&pgbouncer=true`) and `DIRECT_URL` (Neon **direct** connection string with `?sslmode=require`).
3. **Generate Prisma Client & push schema to Neon:**
   ```bash
   npm run prisma:generate
   npm run prisma:push
   ```
4. **Seed synthetic demo dataset (idempotent):**
   ```bash
   npm run seed
   ```
5. **Start development server:**
   ```bash
   npm run dev
   ```
   - Health Check: `http://localhost:5000/api/health`
   - Interactive Swagger UI: `http://localhost:5000/api/docs`
   - Raw OpenAPI Spec: `http://localhost:5000/api/docs.json`

---

## 3. Demo Credentials & E2E Verification

Running `npm run seed` provisions three staff accounts (all using password `Password123!`) and six `[SYNTHETIC DEMO]` customer scenarios (normal retail users, a 3-node mule-ring cluster, and a `CRITICAL` impossible-travel account takeover with active case `CASE-2026-9001`):

| Role | Email | Password |
| :--- | :--- | :--- |
| `ADMIN` | `admin@riskpulse.io` | `Password123!` |
| `INVESTIGATOR` | `investigator@riskpulse.io` | `Password123!` |
| `ANALYST` | `analyst@riskpulse.io` | `Password123!` |

With the server running (`npm run dev`), run the automated REST + real-time Socket.IO verification suite in a second terminal:
```bash
npm run verify:e2e
```

---

## 4. Free-Tier Cloud Deployment (Neon PostgreSQL + Render Web Service)

### Step A: Render Web Service Settings
Create a new **Web Service** on [Render](https://render.com) connected to this repository:
- **Root Directory:** `server`
- **Runtime:** `Node`
- **Build Command:** `npm install && npx prisma generate && npm run build`
- **Start Command:** `npm start`
- **Instance Type:** `Free`

### Step B: Required Render Environment Variables
| Variable | Value / Description |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon **pooled** URI (`...-pooler...neon.tech/neondb?sslmode=require&pgbouncer=true`) |
| `DIRECT_URL` | Neon **direct** URI (`...neon.tech/neondb?sslmode=require`) |
| `JWT_SECRET` | Strong 32+ character random secret (`openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | `1d` |
| `CORS_ORIGIN` | Comma-separated frontend URLs (e.g., `http://localhost:5173,https://your-frontend.vercel.app`) |

*(Render automatically injects `PORT`.)*

### Step C: Keep-Alive Setup (`cron-job.org`)
Render free web services spin down after 15 minutes of inactivity. To keep demos responsive:
1. Create a free account at [cron-job.org](https://cron-job.org).
2. Create a cron job targeting `https://<your-render-service>.onrender.com/api/health` (`GET`).
3. Set schedule to **every 10 minutes**.

---

## 5. Teammate Integration Contracts

- **Interactive API Playground:** Browse `/api/docs` (no token required to open UI; click **Authorize** and paste your JWT from `POST /api/auth/login`).
- **Database Source of Truth:** `server/prisma/schema.prisma`
- **Shared TypeScript Types & Envelopes:** Copy or import `server/src/types/shared.ts`.

### Quick Map by Role
- **Person 1 (Frontend & Live Dashboard):**
  - Auth: `POST /api/auth/login`, `GET /api/auth/me`
  - KPIs & Charts: `GET /api/dashboard/overview`, `/risk-distribution`, `/transaction-trends?days=7`, `/recent-alerts`, `/activity`
  - Live Alerts Socket.IO: Connect via `io(BACKEND_ORIGIN, { auth: { token } })` and subscribe to `alert:created` and `alert:updated`.
- **Person 3 (Customer, Device & Behavioural Intelligence):**
  - Customers & Activity: `/api/customers`, `/api/customers/:id/activity`, `/api/customers/:id/risk`
  - Cryptographic Device Verification: `POST /api/devices/register` (PEM public keys only), `POST /api/devices/verify`
  - Privacy-Safe Telemetry: `POST /api/behaviour/events` (never send passwords/keystrokes/PINs/CVVs), `GET /api/behaviour/:customerId/analysis`
- **Person 4 (Fraud Network & Investigation Workflow):**
  - Relationship Graph: `GET /api/network/:customerId` (`nodes`, `edges`, plus non-proof-of-fraud disclaimer)
  - Alert Triage: `GET /api/alerts`, `PATCH /api/alerts/:id/acknowledge`, `PATCH /api/alerts/:id/resolve`
  - Case Management & Feedback Loop: `/api/cases`, `POST /api/cases/:id/notes`, `POST /api/cases/:id/feedback`
