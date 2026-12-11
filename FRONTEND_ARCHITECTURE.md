# RiskPulse Frontend Architecture

## 1. Tech Stack
- **Framework:** Next.js 16.5.1 (App Router) + React 19.3.1
- **Language:** TypeScript (strict mode)
- **Styling:** Tailwind CSS v4 + CSS custom properties in `src/app/globals.css`
- **UI Primitives:** Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-slot`) + `class-variance-authority`
- **Charts & Icons & Validation:** `recharts`, `lucide-react`, `zod`

## 2. Design System Tokens
Defined in `src/app/globals.css`:
- Background: `#0B1220` (`bg-rp-bg`)
- Sidebar: `#111B2E` (`bg-rp-sidebar`)
- Cards: `#172338` (`bg-rp-card`)
- Borders: `#26354B` (`border-rp-border`)
- Primary Accent: `#8B5CF6` (`bg-rp-primary`, `text-rp-primary`)
- Success: `#10B981` (`--rp-success`)
- Warning: `#F59E0B` (`--rp-warning`)
- Critical: `#EF4444` (`--rp-critical`)
- Typography: `Inter` via `next/font/google` (`--font-inter`)

## 3. Folder Structure
```text
src/
  app/
    (auth)/
      login/page.tsx
      register/page.tsx
      forgot-password/page.tsx
    (workspace)/
      dashboard/page.tsx
      customers/page.tsx
      customers/[id]/page.tsx
      notifications/page.tsx
      reports/page.tsx
      profile/page.tsx
      settings/page.tsx
      customer-intelligence/page.tsx
      fraud-intelligence/page.tsx
  components/
    dashboard/                  # KpiCard, DashboardCharts
    layout/                     # AppShell, Sidebar, TopNav, Breadcrumbs
    reports/                    # ReportsCharts
    shared/                     # RiskBadge, StatusBadge, PageHeader, States, SyntheticDataBadge
    ui/                         # Button, Card, Badge, Input, Table, Dialog, Sheet, DropdownMenu
  config/                       # env.ts, navigation.ts
  contexts/                     # AuthContext.tsx
  data/mock/                    # Isolated synthetic demo datasets (isSynthetic: true)
  features/                     # Module boundaries for auth, Person 3, Person 4
  hooks/
  lib/                          # utils.ts
  services/
    api/                        # client.ts, riskpulse.ts
    auth/                       # index.ts
    notifications/              # index.ts, realtime.ts
  types/                        # auth.ts, risk.ts, api.ts, navigation.ts, integrations.ts
```

## 4. Centralised API & Demo Fallback Pattern
- `src/services/api/client.ts` reads `NEXT_PUBLIC_API_BASE_URL` via `src/config/env.ts`, passes `credentials: "include"`, enforces request timeouts, normalizes errors into `ApiClientError`, and invokes a registered 401 handler.
- `src/services/api/riskpulse.ts` and `src/services/auth/index.ts` call the live backend when configured and fall back to `src/data/mock/*` only when `NEXT_PUBLIC_ENABLE_DEMO_DATA` is enabled, flagging `isSynthetic: true` so the UI displays `<SyntheticDataBadge />`.

## 5. Role-Based Navigation
- `Admin`: All core screens + Customer Intelligence (P3) + Fraud Investigation (P4) + Admin Governance in Settings.
- `Investigator`: All core screens + Customer Intelligence (P3) + Fraud Investigation (P4).
- `Analyst`: Core screens + Customer Intelligence (P3); Fraud Investigation (P4) and Admin Governance are hidden/gated in UI.
- Actual authorization must always be enforced on Person 2's backend.
