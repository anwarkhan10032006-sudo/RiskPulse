"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Fingerprint,
  Laptop,
  Network,
  ScanFace,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/contexts/AuthContext";
import { ModuleCapabilityStatus } from "@/features/customer-intelligence/components/ModuleCapabilityStatus";
import { PhaseSectionCard } from "@/features/customer-intelligence/components/PhaseSectionCard";
import { PROPOSED_PERSON2_ENDPOINTS } from "@/features/customer-intelligence/data/syntheticFoundation";
import {
  loadCustomerDirectoryForIntel,
  loadCustomerSignalSummary,
} from "@/features/customer-intelligence/services/customerIntelApi";
import type {
  BackendContractStatus,
  CustomerIntelligenceSectionId,
  CustomerIntelligenceSignalSummary,
} from "@/features/customer-intelligence/types";
import type { CustomerSummary } from "@/types/risk";

const SECTION_TABS: Array<{
  id: CustomerIntelligenceSectionId;
  label: string;
  phaseBadge: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "overview",
    label: "Foundation & Contracts",
    phaseBadge: "Phase 1",
    icon: Fingerprint,
  },
  {
    id: "onboarding",
    label: "Customer Onboarding",
    phaseBadge: "Phase 2",
    icon: UserCheck,
  },
  {
    id: "devices-signatures",
    label: "Devices & Signatures",
    phaseBadge: "Phase 2",
    icon: Laptop,
  },
  {
    id: "biometrics-liveness",
    label: "Face & Liveness",
    phaseBadge: "Phase 3",
    icon: ScanFace,
  },
  {
    id: "behaviour-ato",
    label: "Behaviour & ATO",
    phaseBadge: "Phase 3",
    icon: ShieldAlert,
  },
];

export function CustomerIntelligenceWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
  const { user, appPrefs } = useAuth();

  const [activeTab, setActiveTab] =
    React.useState<CustomerIntelligenceSectionId>("overview");
  const [directory, setDirectory] = React.useState<CustomerSummary[]>([]);
  const [signalSummary, setSignalSummary] =
    React.useState<CustomerIntelligenceSignalSummary | null>(null);
  const [backendStatus, setBackendStatus] =
    React.useState<BackendContractStatus>("awaiting_contract");
  const [isSynthetic, setIsSynthetic] = React.useState<boolean>(true);
  const [notice, setNotice] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadWorkspaceData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dirRes, summaryRes] = await Promise.all([
        loadCustomerDirectoryForIntel(),
        loadCustomerSignalSummary(customerId),
      ]);
      setDirectory(dirRes.data);
      setSignalSummary(summaryRes.data);
      setBackendStatus(
        customerId ? summaryRes.backendStatus : dirRes.backendStatus,
      );
      setIsSynthetic(dirRes.isSynthetic || summaryRes.isSynthetic);
      setNotice(summaryRes.notice ?? dirRes.notice);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to initialize Customer Intelligence workspace.",
      );
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  React.useEffect(() => {
    let active = true;
    void Promise.all([
      loadCustomerDirectoryForIntel(),
      loadCustomerSignalSummary(customerId),
    ])
      .then(([dirRes, summaryRes]) => {
        if (!active) return;
        setDirectory(dirRes.data);
        setSignalSummary(summaryRes.data);
        setBackendStatus(
          customerId ? summaryRes.backendStatus : dirRes.backendStatus,
        );
        setIsSynthetic(dirRes.isSynthetic || summaryRes.isSynthetic);
        setNotice(summaryRes.notice ?? dirRes.notice);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to initialize Customer Intelligence workspace.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [customerId]);

  const handleCustomerChange = (nextCustomerId: string) => {
    if (!nextCustomerId) {
      router.replace("/customer-intelligence");
      return;
    }
    router.replace(
      `/customer-intelligence?customerId=${encodeURIComponent(nextCustomerId)}`,
    );
  };

  if (loading) {
    return (
      <LoadingState
        title="Initializing Customer Intelligence module..."
        description="Loading customer context and verifying integration boundaries."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Customer Intelligence Initialization Error"
        message={error}
        onRetry={() => void loadWorkspaceData()}
      />
    );
  }

  const canInvestigate = user.role === "Admin" || user.role === "Investigator";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Intelligence &amp; Security"
        description="Person 3 module foundation for onboarding, cryptographic device identity, biometric verification, behavioural drift, and account takeover monitoring."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">Phase 1 Foundation</Badge>
            {isSynthetic && appPrefs.showSyntheticBadges ? (
              <SyntheticDataBadge />
            ) : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={customerId ? `/customers/${customerId}` : "/customers"}>
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>
                  {customerId ? "Back to Customer Profile" : "Customer Directory"}
                </span>
              </Link>
            </Button>
            {customerId && canInvestigate ? (
              <Button asChild size="sm">
                <Link
                  href={`/fraud-intelligence?customerId=${encodeURIComponent(customerId)}`}
                >
                  <Network className="h-3.5 w-3.5" />
                  <span>Fraud Investigation (P4)</span>
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Customer Context Selector & Summary Card */}
      <Card className="border-rp-primary/35">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">
              {signalSummary
                ? `Active Subject: ${signalSummary.customerName ?? signalSummary.customerId} (${signalSummary.customerId})`
                : "Select a Monitored Customer Context"}
            </CardTitle>
            <CardDescription>
              {signalSummary
                ? "Deep-link context preserved. Phase 2 and Phase 3 workflows will operate against this customer context."
                : "Choose a customer record to inspect its Phase 1 contract summary or jump directly from Customer Overview."}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ci-customer-select" className="sr-only">
              Select customer
            </label>
            <select
              id="ci-customer-select"
              value={customerId}
              onChange={(e) => handleCustomerChange(e.target.value)}
              className="h-9 rounded-lg border border-rp-border bg-rp-sidebar px-3 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
            >
              <option value="">-- Select Customer --</option>
              {directory.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id} · {item.name} ({item.riskLevel})
                </option>
              ))}
            </select>
            {signalSummary ? (
              <>
                <RiskBadge
                  level={signalSummary.riskLevel}
                  score={signalSummary.riskScore}
                />
                {signalSummary.accountStatus ? (
                  <StatusBadge status={signalSummary.accountStatus} />
                ) : null}
              </>
            ) : null}
          </div>
        </CardHeader>
        {notice ? (
          <CardContent className="text-xs text-rp-text-secondary">
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/70 p-3">
              {notice}
            </div>
          </CardContent>
        ) : null}
      </Card>

      {/* Browser & Adapter Readiness */}
      <ModuleCapabilityStatus backendStatus={backendStatus} />

      {/* Section Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Customer Intelligence Sections"
        className="flex flex-wrap gap-2 border-b border-rp-border pb-3"
      >
        {SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                isSelected
                  ? "border-rp-primary/60 bg-rp-primary/15 text-rp-text"
                  : "border-rp-border bg-rp-card text-rp-text-secondary hover:bg-rp-card-elevated hover:text-rp-text"
              }`}
            >
              <Icon className="h-3.5 w-3.5 text-rp-primary" />
              <span>{tab.label}</span>
              <Badge variant={tab.phaseBadge === "Phase 1" ? "success" : "neutral"}>
                {tab.phaseBadge}
              </Badge>
            </button>
          );
        })}
      </div>

      {/* Active Section Content */}
      {activeTab === "overview" ? (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Person 4 Handoff Contract (CustomerIntelligenceSignalSummary)
                </CardTitle>
                <CardDescription>
                  Read-model structure consumed by Fraud Intelligence (/fraud-intelligence)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-rp-text-secondary">
                {signalSummary ? (
                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-rp-border bg-rp-sidebar/70 p-3">
                    <div>
                      <span className="text-rp-text-muted">Onboarding Status</span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.onboardingStatus}
                      </p>
                    </div>
                    <div>
                      <span className="text-rp-text-muted">Device Trust</span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.deviceTrustLevel}
                      </p>
                    </div>
                    <div>
                      <span className="text-rp-text-muted">Face / Liveness</span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.faceVerificationStatus} /{" "}
                        {signalSummary.livenessCheckStatus}
                      </p>
                    </div>
                    <div>
                      <span className="text-rp-text-muted">ECDSA Key Verified</span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.digitalSignatureVerified
                          ? "Yes (key possession)"
                          : "Pending Phase 2"}
                      </p>
                    </div>
                    <div className="col-span-2 border-t border-rp-border pt-2">
                      <span className="text-rp-text-muted">
                        Corroborated Multi-Signal ATO Flag
                      </span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.corroboratedAtoRisk
                          ? `Elevated (${signalSummary.atoSignals.length} supporting indicators)`
                          : "Not triggered (requires multi-signal corroboration)"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p>
                    Select a customer above to preview the{" "}
                    <code className="text-rp-primary">
                      CustomerIntelligenceSignalSummary
                    </code>{" "}
                    payload structure for Person 4.
                  </p>
                )}
                <p>
                  Feature module boundary:{" "}
                  <code className="text-rp-primary">
                    src/features/customer-intelligence/
                  </code>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Module Isolation &amp; Shared Code Boundary
                </CardTitle>
                <CardDescription>
                  Phase 1 architectural guardrails
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-xs text-rp-text-secondary">
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rp-success" />
                    <span>
                      Renders inside Person 1&apos;s shared{" "}
                      <code className="text-rp-text">AppShell</code>,{" "}
                      <code className="text-rp-text">AuthContext</code>, and{" "}
                      <code className="text-rp-text">rp-*</code> design tokens.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rp-success" />
                    <span>
                      Uses isolated API adapters in{" "}
                      <code className="text-rp-text">
                        services/customerIntelApi.ts
                      </code>{" "}
                      so unconfirmed Person 2 routes are never assumed live.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rp-success" />
                    <span>
                      Preserves Phase 2/3 gating: no premature biometric ML,
                      liveness, or keypair mutations in Phase 1.
                    </span>
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Proposed Person 2 Backend API Contracts
              </CardTitle>
              <CardDescription>
                Endpoint specifications coordinated with Person 2 (status: awaiting{" "}
                <code className="text-rp-primary">origin/Backend</code> implementation)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Method</TableHead>
                    <TableHead>Proposed Path</TableHead>
                    <TableHead>Domain</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Contract Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PROPOSED_PERSON2_ENDPOINTS.map((ep) => (
                    <TableRow key={ep.id}>
                      <TableCell>
                        <Badge variant="info">{ep.method}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-rp-text">
                        {ep.path}
                      </TableCell>
                      <TableCell className="capitalize text-xs text-rp-text-secondary">
                        {ep.domain}
                      </TableCell>
                      <TableCell className="text-xs text-rp-text-secondary">
                        {ep.purpose}
                      </TableCell>
                      <TableCell>
                        <Badge variant="warning">Awaiting Person 2</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {activeTab === "onboarding" ? (
        <PhaseSectionCard
          title="Customer Onboarding & Information Management"
          phaseLabel="Scheduled: Phase 2"
          description="Customer registration, personal/contact/account collection, identity document metadata digest, verification progress, and suspicious onboarding indicators."
          plannedFeatures={[
            "Multi-section Zod-validated customer onboarding form",
            "Identity document upload with client SHA-256 file digest",
            "Customer verification progress tracker & profile updates",
            "Explainable suspicious onboarding activity indicators",
          ]}
          securityBoundaries={[
            "Never persist unvalidated inputs or expose sensitive PII in logs",
            "Treat onboarding flags as explainable indicators, not automated guilt labels",
          ]}
          backendDependencies={[
            "POST /customers",
            "GET /customers",
            "GET /customers/:id",
            "PATCH /customers/:id",
          ]}
        />
      ) : null}

      {activeTab === "devices-signatures" ? (
        <PhaseSectionCard
          title="Device Intelligence & Web Crypto Digital Signatures"
          phaseLabel="Scheduled: Phase 2"
          description="Permitted device registration, known vs. new device intelligence, and ECDSA P-256 (SHA-256) challenge-response signatures."
          plannedFeatures={[
            "Non-invasive permitted device metadata & reference generation",
            "Known devices table, activity timeline & unusual device alerts",
            "Web Crypto ECDSA P-256 non-extractable keypair stored in IndexedDB",
            "Fresh challenge signing & public-key signature verification workflow",
          ]}
          securityBoundaries={[
            "Private keys never leave the client device and are never displayed in UI",
            "Single-use fresh nonce challenges prevent replay attacks",
            "Valid digital signature proves key possession, not human identity",
          ]}
          backendDependencies={[
            "POST /devices/register",
            "GET /devices/:customerId",
            "POST /devices/verify",
            "POST /signatures/keys",
            "POST /signatures/challenge",
            "POST /signatures/verify",
          ]}
        />
      ) : null}

      {activeTab === "biometrics-liveness" ? (
        <PhaseSectionCard
          title="Face Detection, Recognition & Liveness Verification"
          phaseLabel="Scheduled: Phase 3"
          description="Consent-gated camera capture, face presence vs. identity matching, interactive liveness challenges, and clearly labelled heuristic presentation checks."
          plannedFeatures={[
            "Explicit customer consent gate before MediaDevices camera access",
            "Face presence detection separate from reference face comparison",
            "Blink / head-movement liveness challenge with failure reasons & retry",
            "Manual verification fallback when camera is denied or unsupported",
          ]}
          securityBoundaries={[
            "Face detection alone does not prove identity",
            "Avoid unnecessary storage of raw face images; process in memory",
            "Heuristic presentation checks must be labelled prototype/non-certified",
          ]}
          backendDependencies={[
            "POST /customers/:id/verification-events (status & metadata only)",
          ]}
        />
      ) : null}

      {activeTab === "behaviour-ato" ? (
        <PhaseSectionCard
          title="Behavioural Intelligence & Account Takeover Monitoring"
          phaseLabel="Scheduled: Phase 3"
          description="Privacy-safe interaction telemetry, customer baseline & drift comparison, and multi-signal Account Takeover correlation."
          plannedFeatures={[
            "Session, navigation, form duration & modification frequency metadata",
            "Baseline comparison chart, activity timeline & explainable drift flags",
            "Multi-signal ATO engine combining device, behaviour, signature & profile changes",
            "Handoff of supporting evidence to Person 4 (/fraud-intelligence)",
          ]}
          securityBoundaries={[
            "Never collect passwords, typed keystrokes, or private message content",
            "Never flag Account Takeover from a single new device or IP alone",
          ]}
          backendDependencies={[
            "POST /behaviour/events",
            "GET /behaviour/:customerId",
            "GET /behaviour/:customerId/analysis",
            "GET /customers/:id/intelligence-summary",
          ]}
        />
      ) : null}
    </div>
  );
}
