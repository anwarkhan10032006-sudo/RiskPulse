# RiskPulse — Feature Deep-Dive & Testing Guide (`about_features.md`)

This document explains **how every RiskPulse feature works internally** (data flow, algorithms, security rules, and UI integration) and provides **step-by-step UI walkthroughs and PowerShell / `curl` API test cases** with expected results.

---

## 1. Authentication, JWT Sessions & Role-Based Access Control (RBAC)

### How It Works
- **Backend:** `server/src/services/auth.service.ts` hashes passwords with `bcryptjs` (12 salt rounds), issues signed HS256 JWTs (`sub`, `email`, `role`), and logs every login as `USER_LOGIN` in `AuditLog`.
- **Middleware:** `authenticate` validates `Authorization: Bearer <token>` and verifies `user.isActive === true` in PostgreSQL on every request. `authorize(...roles)` enforces `ADMIN`, `INVESTIGATOR`, and `ANALYST` permissions (returning HTTP `403` on unauthorized role actions such as an `ANALYST` attempting to resolve a fraud alert or update a case).
- **Frontend:** `client/src/lib/apiClient.ts` attaches `Authorization: Bearer <token>` on every API call and automatically clears the session and redirects to `/login` on HTTP `401`.

### How to Test
- **UI Walkthrough:** Open `http://localhost:3000/login`, select the **Admin**, **Investigator**, or **Analyst** portal tab, and sign in with the matching account (`admin@riskpulse.io` / `Admin@12345`, `investigator@riskpulse.io` / `Invest@12345`, or `analyst@riskpulse.io` / `Analyst@12345`). Verify that signing into a mismatched portal tab shows a clear role-mismatch alert, and that signing into the matching tab opens the refined light SaaS dashboard with the deep midnight-navy sidebar and live KPIs/charts.
- **API Test (PowerShell):**
```powershell
$base = "http://localhost:5000/api"

# Register an Admin account (201 Created)
$reg = Invoke-RestMethod -Uri "$base/auth/register" -Method Post -ContentType "application/json" -Body (@{
  name     = "Security Admin"
  email    = "admin.test@riskpulse.io"
  password = "Password123!"
  role     = "ADMIN"
} | ConvertTo-Json)

# Login (200 OK -> returns JWT token + safe user object)
$login = Invoke-RestMethod -Uri "$base/auth/login" -Method Post -ContentType "application/json" -Body (@{
  email    = "admin.test@riskpulse.io"
  password = "Password123!"
} | ConvertTo-Json)
$token = $login.data.token
$headers = @{ Authorization = "Bearer $token" }

# Verify current profile (200 OK)
Invoke-RestMethod -Uri "$base/auth/me" -Method Get -Headers $headers
```
- **Expected Result:** `201` on register, `200` on login and `/me` with `{ success: true, data: { user: { role: "ADMIN", ... } } }`, and `401` if called without `Authorization` header.

---

## 2. Customer Management & Financial Baselines

### How It Works
- `POST /api/customers` atomically creates a `Customer` and its 1:1 `CustomerProfile` (`averageTransactionAmount`, `expectedMonthlyVolume`, `country`, `city`, `preferredCurrency`) inside a Prisma transaction and records `CUSTOMER_CREATED` in `AuditLog`.
- `PATCH /api/customers/:id` (restricted to `ADMIN` / `INVESTIGATOR`) updates customer or profile attributes and stamps `CustomerProfile.lastProfileChangeAt = now()`, which feeds the Risk Engine's 24-hour profile-change modifier.
- `POST /api/customers/:id/beneficiaries` adds a payee and also updates `lastProfileChangeAt`.
- `GET /api/customers/:id/activity` merges transactions, sessions, behavioural events, and alerts into a unified chronological timeline.

### How to Test
- **UI Walkthrough:** Navigate to `/customers` or `/customer-intelligence` -> **Onboarding & Info** tab -> submit a new customer with `averageTransactionAmount: 5000` and `country: India`.
- **API Test (PowerShell):**
```powershell
$cust = Invoke-RestMethod -Uri "$base/customers" -Method Post -Headers $headers -ContentType "application/json" -Body (@{
  externalId = "CUST-LIVE-001"
  fullName   = "Rohan Sharma"
  email      = "rohan.live@institution.com"
  phone      = "+919876543210"
  kycStatus  = "VERIFIED"
  profile    = @{
    city                     = "Bengaluru"
    country                  = "India"
    expectedMonthlyVolume    = 50000
    averageTransactionAmount = 5000
    preferredCurrency        = "INR"
  }
} | ConvertTo-Json -Depth 4)
$customerId = $cust.data.customer.id

# Fetch unified customer timeline (200 OK)
Invoke-RestMethod -Uri "$base/customers/$customerId/activity" -Method Get -Headers $headers
```
- **Expected Result:** `201 Created` with `customer.id`, `profile.averageTransactionAmount = 5000`, and `200 OK` on `/activity` and `/customers`.

---

## 3. Device Registration & ECDSA P-256 Cryptographic Verification

### How It Works
- `POST /api/devices/register` upserts a `Device` by `fingerprintHash` and optionally registers a PEM-encoded public key in `DeviceSignature`. Zod validation explicitly **rejects any payload containing `PRIVATE KEY` or unexpected fields** (`privateKey` is never accepted or stored).
- `POST /api/devices/verify` verifies a client-signed `challenge` (`signatureBase64`) against the device's active public keys using Node's native `crypto.verify('sha256', ...)` (supporting ECDSA P-256 and RSA). Valid signatures update `Device.lastSeenAt`.

### How to Test
- **UI Walkthrough:** Open `/customer-intelligence` -> select customer -> **Devices & ECDSA Keys** tab -> register device -> generate Web Crypto ECDSA P-256 keypair -> run challenge verification.
- **API Test (Node/PowerShell):**
  1. Generate a test keypair locally, register the **public** PEM with `POST /api/devices/register`, sign `"challenge-001"` locally with the private key, and submit `{ deviceId, challenge, signatureBase64 }` to `POST /api/devices/verify`.
- **Expected Result:** `200 OK` with `{ success: true, data: { verified: true, deviceId, algorithm: "ECDSA-P256" } }`. Invalid signatures return `{ verified: false, reason: "..." }`.

---

## 4. Privacy-Safe Behavioural Monitoring & Baseline Drift

### How It Works
- `POST /api/behaviour/events` accepts a single event, an array, or `{ events: [...] }`.
- **Privacy Guard:** `server/src/validators/behaviour.validator.ts` recursively scans every object key (at root and inside `metadata`) and rejects any key matching `password`, `keystroke`, `typedText`, `pin`, or `cvv` with HTTP `400`.
- `GET /api/behaviour/:customerId/analysis` computes a statistical baseline from historical events (`avgDurationMs`, `eventsPerMinute`, `actionCategoryDistribution`) and compares the latest session or 30-minute window against it, flagging `> 2.5x` duration shifts (`BEHAVIOUR_DURATION_SHIFT`) or sub-150ms rapid automation bursts (`BEHAVIOUR_RAPID_AUTOMATION_CADENCE`).

### How to Test
- **API Test (PowerShell):**
```powershell
# Valid telemetry (201 Created)
Invoke-RestMethod -Uri "$base/behaviour/events" -Method Post -Headers $headers -ContentType "application/json" -Body (@{
  customerId     = $customerId
  eventType      = "PAYMENT_CONFIRM"
  actionCategory = "PAYMENT_FLOW"
  durationMs     = 1450
  metadata       = @{ screen = "transfer_review" }
} | ConvertTo-Json -Depth 4)

# Forbidden key privacy check (expected: 400 Bad Request)
try {
  Invoke-RestMethod -Uri "$base/behaviour/events" -Method Post -Headers $headers -ContentType "application/json" -Body (@{
    customerId     = $customerId
    eventType      = "LOGIN"
    actionCategory = "AUTH"
    metadata       = @{ password = "never-allowed" }
  } | ConvertTo-Json -Depth 4)
} catch { $_.Exception.Response.StatusCode.value__ }
```
- **Expected Result:** `201 Created` for valid metadata; `400` for forbidden sensitive keys; `200 OK` on `GET /api/behaviour/:customerId/analysis`.

---

## 5. Explainable Hybrid Risk Scoring Engine & Statistical Outlier Detector

### How It Works
Located in `server/src/risk-engine/`:
1. **Signal Evaluators (`signals.ts` + `weights.config.ts`):**
   - **Velocity (`0–40` pts):** `>= 3` txns in 10 min or `>= 6` in 1 hr (`30` pts); `>= 5` in 10 min or `>= 10` in 1 hr (`40` pts).
   - **Amount Deviation (`0–20` pts):** `>= 5x` average (`20` pts), `>= 3x` (`14` pts), or `>= 50%` of monthly volume (`16` pts).
   - **Device Posture (`0–15` pts):** Unregistered/untrusted device on high-value transfer (`15` pts), untrusted device (`8` pts), or missing verified signature on high-value transfer (`10` pts).
   - **IP / Network (`0–15` pts):** Unseen IP address compared against prior transactions/sessions (`15` pts; customer's first IP is not penalized).
   - **Location & Geo-Velocity (`0–10` pts):** Haversine impossible travel (`> 100 km` at `> 900 km/h`, `10` pts) or country mismatch (`8–10` pts).
   - **Contextual Modifiers:** Behavioural baseline deviation (`6–10` pts) and profile/beneficiary modified within 24 hours (`10` pts).
2. **Isolated Statistical Anomaly Detector (`anomaly.detector.ts`):**
   - Zero database/HTTP coupling; computes **Amount Z-score** (`>= 2.5`), **Inter-Transaction Interval burst ratio**, and **Behavioural Duration Z-score** (`>= 2.5`) once `>= 3` historical completed samples exist, contributing up to `15` bonus points (`STATISTICAL_OUTLIER`).
3. **Classification & Automated Actions (`scorer.ts`):**
   - Capped at `0–100`: `0–29 = LOW`, `30–59 = MEDIUM`, `60–79 = HIGH`, `80–100 = CRITICAL`.
   - Transaction status: `COMPLETED` (`< 60`), `FLAGGED` (`60–84`), `BLOCKED` (`>= 85`).
   - Whenever `riskScore >= 60`, updates `Customer.isFlagged = true`, creates an `OPEN` `FraudAlert`, and broadcasts `alert:created` over Socket.IO.

### How to Test
- **API Test (PowerShell):**
```powershell
# 1. Normal LOW-risk transaction (expected: LOW, COMPLETED, no alert)
Invoke-RestMethod -Uri "$base/transactions" -Method Post -Headers $headers -ContentType "application/json" -Body (@{
  customerId = $customerId
  amount     = 4200
  currency   = "INR"
  channel    = "UPI"
  ipAddress  = "49.37.200.10"
  location   = "Bengaluru"
  country    = "India"
  latitude   = 12.9716
  longitude  = 77.5946
} | ConvertTo-Json)

# 2. High-risk anomalous burst (expected: HIGH/CRITICAL, FLAGGED/BLOCKED, OPEN FraudAlert)
1..3 | ForEach-Object {
  $res = Invoke-RestMethod -Uri "$base/transactions" -Method Post -Headers $headers -ContentType "application/json" -Body (@{
    customerId = $customerId
    amount     = 75000
    currency   = "INR"
    channel    = "IMPS"
    ipAddress  = "185.220.101.$_"
    location   = "Frankfurt"
    country    = "Germany"
    latitude   = 50.1109
    longitude  = 8.6821
  } | ConvertTo-Json)
  "$($_): score=$($res.data.riskAssessment.riskScore) level=$($res.data.riskAssessment.riskLevel) status=$($res.data.transaction.status) alert=$($res.data.alert.id)"
}
```

---

## 6. Real-Time Alerts & Socket.IO Live Streaming

### How It Works
- `server/src/sockets/alert.socket.ts` authenticates every Socket.IO handshake via JWT (`auth.token` or `Authorization` header) and joins the client to `alerts` and `role:<ROLE>`.
- `client/src/lib/socket.ts` maintains the connection; `TopNav` shows the live status dot (`Live` / `Reconnecting` / `Standby`), and `Dashboard` + `FraudIntelligenceWorkbench` subscribe to `alert:created` and `alert:updated` for instant UI updates.
- `PATCH /api/alerts/:id/acknowledge` (all roles) and `PATCH /api/alerts/:id/resolve` (`ADMIN` / `INVESTIGATOR` only) update status, log to `AuditLog`, and emit `alert:updated`.

### How to Test
- **UI Walkthrough:** Keep `/dashboard` open in a browser tab (verify green **Live** pill in the top bar), submit the high-risk transaction burst above, and watch the Dashboard KPIs, Recent Alerts card, and Notification bell indicator update automatically.
- **API Test (PowerShell):**
```powershell
$alerts = Invoke-RestMethod -Uri "$base/alerts?status=OPEN" -Method Get -Headers $headers
$alertId = $alerts.data.items[0].id

# Acknowledge (200 OK -> emits alert:updated)
Invoke-RestMethod -Uri "$base/alerts/$alertId/acknowledge" -Method Patch -Headers $headers

# Resolve (200 OK for ADMIN/INVESTIGATOR; 403 for ANALYST)
Invoke-RestMethod -Uri "$base/alerts/$alertId/resolve" -Method Patch -Headers $headers -ContentType "application/json" -Body (@{
  status         = "RESOLVED"
  resolutionNote = "Confirmed unauthorized transfer with customer."
} | ConvertTo-Json)
```

---

## 7. Cross-Account Network Graph & Investigation Cases

### How It Works
- **Network Graph (`GET /api/network/:customerId`):** Combines stored `AccountRelationship` edges with dynamically discovered shared `Device`, `ipAddress`, and `Beneficiary.accountNumber` connections across accounts. Always returns `metadata.isStandaloneProofOfFraud: false` and an explicit disclaimer.
- **Investigation Cases (`/api/cases`):** Auto-generates `CASE-YYYY-XXXX` identifiers, supports status/priority/assignee updates (`ADMIN`/`INVESTIGATOR`), analyst notes (`POST /api/cases/:id/notes`), and ground-truth investigator feedback (`POST /api/cases/:id/feedback`) logged in `AuditLog`.

### How to Test
- **UI Walkthrough:** Open `/fraud-intelligence` -> switch cleanly between **Transactions**, **Cases**, **Fraud Network**, **Mule Flow Analysis**, and **AI Copilot** tabs.
- **API Test (PowerShell):**
```powershell
# Inspect cross-account network graph (200 OK)
Invoke-RestMethod -Uri "$base/network/$customerId" -Method Get -Headers $headers

# Create case, add note, submit feedback
$c = Invoke-RestMethod -Uri "$base/cases" -Method Post -Headers $headers -ContentType "application/json" -Body (@{
  customerId = $customerId
  title      = "Foreign IMPS Burst Investigation"
  summary    = "Blocked INR 75,000 transfer exhibiting impossible travel."
  priority   = "CRITICAL"
} | ConvertTo-Json)
$caseId = $c.data.case.id

Invoke-RestMethod -Uri "$base/cases/$caseId/notes" -Method Post -Headers $headers -ContentType "application/json" -Body (@{
  content = "Outbound call verified customer did not authorize Frankfurt transfer."
} | ConvertTo-Json)

Invoke-RestMethod -Uri "$base/cases/$caseId/feedback" -Method Post -Headers $headers -ContentType "application/json" -Body (@{
  isTruePositive = $true
  reason         = "Confirmed account takeover."
  alertId        = $alertId
} | ConvertTo-Json)
```

---

## 8. Dashboard Aggregations & Automated E2E Verification

### How It Works
- Five dedicated PostgreSQL aggregation endpoints power `/dashboard` and `/reports`: `/api/dashboard/overview`, `/risk-distribution`, `/transaction-trends?days=7`, `/recent-alerts`, and `/activity`.

### Running the Automated 34-Check Verification Suite
With the backend running (`npm run dev:server`), run:
```powershell
cd server
npm run verify:e2e
```
This executes 34 end-to-end assertions across Root/Health/Swagger, Auth & RBAC (`403` enforcement), Socket.IO JWT handshake, Customer & Device ECDSA P-256 verification, Behavioural Privacy Guard (`400` on forbidden keys), `LOW`/`MEDIUM`/`CRITICAL` + Z-score scoring, live `alert:created` & `alert:updated` broadcasts, Network Graph disclaimer, Investigation Cases/Notes/Feedback, and all 5 Dashboard endpoints.
