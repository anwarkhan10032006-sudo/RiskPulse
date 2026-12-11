"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Fingerprint, Lock, Network, ShieldAlert } from "lucide-react";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskBadge } from "@/components/shared/RiskBadge";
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
import { useAuth } from "@/contexts/AuthContext";
import { MODULE_INTEGRATION_POINTS } from "@/data/mock/integrations";
import { fetchCustomerById, fetchCustomers } from "@/services/api/riskpulse";
import type { CustomerSummary } from "@/types/risk";

function FraudIntelligenceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
  const investigationId = searchParams.get("investigationId") ?? "";
  const { user, appPrefs } = useAuth();

  const [directory, setDirectory] = React.useState<CustomerSummary[]>([]);
  const [fetchedCustomer, setFetchedCustomer] =
    React.useState<CustomerSummary | null>(null);
  const [isSynthetic, setIsSynthetic] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    void fetchCustomers()
      .then((res) => {
        if (active) {
          setDirectory(res.items);
          setIsSynthetic(res.isSynthetic);
        }
      })
      .catch(() => {
        // Ignore directory preload error if unauthenticated
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (!customerId) return;
    let active = true;
    void fetchCustomerById(customerId)
      .then((res) => {
        if (active) {
          setFetchedCustomer(res.customer);
          setIsSynthetic(res.isSynthetic);
        }
      })
      .catch(() => {
        if (active) setFetchedCustomer(null);
      });
    return () => {
      active = false;
    };
  }, [customerId]);

  const customer = customerId ? fetchedCustomer : null;

  const moduleSpec = MODULE_INTEGRATION_POINTS.find(
    (m) => m.id === "fraud-intelligence",
  );

  if (user.role === "Analyst") {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Fraud Intelligence & Investigation"
          description="Role-restricted investigation workbench."
          badge={<Badge variant="warning">Restricted to Investigator &amp; Admin</Badge>}
        />
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="mb-3 h-8 w-8 text-rp-warning" />
            <p className="text-sm font-semibold text-rp-text">
              Investigation Module Requires Investigator or Admin Role
            </p>
            <p className="mt-1 max-w-md text-xs text-rp-text-secondary">
              Your active role is Analyst. Sign in with an Investigator or Admin
              account (or switch preview role in demo mode) to access investigations.
            </p>
            <Button asChild size="sm" className="mt-4">
              <Link href="/customers">Return to Customer Overview</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fraud Intelligence & Investigation"
        description="Shared integration host for Person 4's transaction monitoring, fraud network graph, attack replay, AI copilot, and case management."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">Branch Ready · Pending Merge</Badge>
            {isSynthetic && appPrefs.showSyntheticBadges ? (
              <SyntheticDataBadge />
            ) : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={customerId ? `/customers/${customerId}` : "/notifications"}>
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{customerId ? "Back to Customer" : "Notifications Centre"}</span>
              </Link>
            </Button>
            {customerId ? (
              <Button asChild variant="secondary" size="sm">
                <Link
                  href={`/customer-intelligence?customerId=${encodeURIComponent(customerId)}`}
                >
                  <Fingerprint className="h-3.5 w-3.5" />
                  <span>Customer Intelligence (P3)</span>
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      <Card className="border-rp-primary/40">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">
              Active Investigation Handoff{" "}
              {investigationId ? `· ${investigationId}` : ""}
            </CardTitle>
            <CardDescription>
              {customer
                ? `Subject: ${customer.name} (${customer.id})`
                : "Select a customer below or jump from Dashboard / Notifications"}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select investigation subject"
              value={customerId}
              onChange={(e) => {
                const next = e.target.value;
                const params = new URLSearchParams();
                if (investigationId) params.set("investigationId", investigationId);
                if (next) params.set("customerId", next);
                const qs = params.toString();
                router.replace(
                  qs ? `/fraud-intelligence?${qs}` : "/fraud-intelligence",
                );
              }}
              className="h-9 rounded-lg border border-rp-border bg-rp-sidebar px-3 text-xs text-rp-text"
            >
              <option value="">-- Select Subject --</option>
              {directory.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.riskLevel})
                </option>
              ))}
            </select>
            {customer ? (
              <RiskBadge level={customer.riskLevel} score={customer.riskScore} />
            ) : null}
          </div>
        </CardHeader>
        {customer || investigationId ? (
          <CardContent className="text-xs text-rp-text-secondary">
            Navigation handoff is wired. When{" "}
            <code className="text-rp-primary">origin/Fraud-intelligence</code> is
            merged, <code className="text-rp-primary">src/features/transaction-monitoring/</code>{" "}
            and <code className="text-rp-primary">src/features/investigation/</code>{" "}
            mount directly into this route without duplicating business logic.
          </CardContent>
        ) : null}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Network className="h-4 w-4 text-rp-primary" />
              <span>Person 4 Module Capabilities</span>
            </CardTitle>
            <CardDescription>Owned by Person 4 (branch: Fraud-intelligence)</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm text-rp-text-secondary">
              {(moduleSpec?.capabilities ?? []).map((cap) => (
                <li key={cap} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rp-primary" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rp-warning" />
              <span>Integration Status &amp; Dependency Note</span>
            </CardTitle>
            <CardDescription>Branch boundary &amp; backend endpoint mapping</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-rp-text-secondary">
            <p>{moduleSpec?.notes}</p>
            <div className="rounded-lg border border-rp-border bg-rp-sidebar p-3 font-mono text-[11px] text-rp-text">
              <p>Feature Paths: {moduleSpec?.featureDirectory}</p>
              <p className="mt-1">API Prefix: {moduleSpec?.expectedApiPrefix}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function FraudIntelligencePage() {
  return (
    <React.Suspense fallback={<LoadingState title="Loading Fraud Intelligence..." />}>
      <FraudIntelligenceContent />
    </React.Suspense>
  );
}
