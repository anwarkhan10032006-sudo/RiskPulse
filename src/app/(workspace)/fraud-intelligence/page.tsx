"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Lock, Network, ShieldAlert } from "lucide-react";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskBadge } from "@/components/shared/RiskBadge";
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
import { fetchCustomerById } from "@/services/api/riskpulse";
import type { CustomerSummary } from "@/types/risk";

function FraudIntelligenceContent() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
  const investigationId = searchParams.get("investigationId") ?? "";
  const { user } = useAuth();
  const [fetchedCustomer, setFetchedCustomer] =
    React.useState<CustomerSummary | null>(null);

  React.useEffect(() => {
    if (!customerId) return;
    let active = true;
    void fetchCustomerById(customerId).then((res) => {
      if (active) setFetchedCustomer(res.customer);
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
          badge={<Badge variant="warning">Restricted to Investigator & Admin</Badge>}
        />
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="mb-3 h-8 w-8 text-rp-warning" />
            <p className="text-sm font-semibold text-rp-text">
              Investigation Module Requires Investigator or Admin Role
            </p>
            <p className="mt-1 max-w-md text-xs text-rp-text-secondary">
              Your active UI role is Analyst. Switch roles in the top-right user menu
              to preview Investigator capabilities, or return to Customer Overview.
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
        badge={<Badge variant="info">Awaiting Person 4 Module</Badge>}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={customerId ? `/customers/${customerId}` : "/notifications"}>
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{customerId ? "Back to Customer" : "Notifications Centre"}</span>
            </Link>
          </Button>
        }
      />

      {customer || investigationId ? (
        <Card className="border-rp-primary/40">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base">
                Active Investigation Handoff{" "}
                {investigationId ? `· ${investigationId}` : ""}
              </CardTitle>
              <CardDescription>
                {customer
                  ? `Subject: ${customer.name} (${customer.id})`
                  : "Context carried from RiskPulse alert triage"}
              </CardDescription>
            </div>
            {customer ? (
              <RiskBadge level={customer.riskLevel} score={customer.riskScore} />
            ) : null}
          </CardHeader>
          <CardContent className="text-xs text-rp-text-secondary">
            Navigation handoff is wired. When Person 4 merges{" "}
            <code className="text-rp-primary">src/features/transaction-monitoring/</code>{" "}
            and <code className="text-rp-primary">src/features/investigation/</code>,
            this route will render the live network graph, attack replay, and AI
            copilot for the selected case without duplicating business logic.
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Network className="h-4 w-4 text-rp-primary" />
              <span>Expected Module Capabilities</span>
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
              <span>Integration Status & Dependency Note</span>
            </CardTitle>
            <CardDescription>Phase 3 readiness & boundary verification</CardDescription>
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
