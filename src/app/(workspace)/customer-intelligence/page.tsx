"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Fingerprint, ShieldCheck } from "lucide-react";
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
import { MODULE_INTEGRATION_POINTS } from "@/data/mock/integrations";
import { fetchCustomerById } from "@/services/api/riskpulse";
import type { CustomerSummary } from "@/types/risk";

function CustomerIntelligenceContent() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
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
    (m) => m.id === "customer-intelligence",
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Intelligence & Security"
        description="Shared integration host for Person 3's onboarding, identity verification, device posture, and behavioural modules."
        badge={<Badge variant="info">Awaiting Person 3 Module</Badge>}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={customerId ? `/customers/${customerId}` : "/customers"}>
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{customerId ? "Back to Customer" : "Customer Directory"}</span>
            </Link>
          </Button>
        }
      />

      {customer ? (
        <Card className="border-rp-primary/40">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base">
                Active Customer Context: {customer.name} ({customer.id})
              </CardTitle>
              <CardDescription>{customer.deviceSummary}</CardDescription>
            </div>
            <RiskBadge level={customer.riskLevel} score={customer.riskScore} />
          </CardHeader>
          <CardContent className="text-xs text-rp-text-secondary">
            Deep-link context preserved. Once Person 3 merges{" "}
            <code className="text-rp-primary">src/features/customer-intelligence/</code>,
            this route will render live onboarding, liveness, device, and signature
            verification panels for <strong className="text-rp-text">{customer.id}</strong>.
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Fingerprint className="h-4 w-4 text-rp-primary" />
              <span>Expected Module Capabilities</span>
            </CardTitle>
            <CardDescription>Owned by Person 3 (branch: Customer-intelligence)</CardDescription>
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
              <ShieldCheck className="h-4 w-4 text-rp-success" />
              <span>Integration Status & Dependency Note</span>
            </CardTitle>
            <CardDescription>Phase 3 readiness & boundary verification</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-rp-text-secondary">
            <p>{moduleSpec?.notes}</p>
            <div className="rounded-lg border border-rp-border bg-rp-sidebar p-3 font-mono text-[11px] text-rp-text">
              <p>Feature Path: {moduleSpec?.featureDirectory}</p>
              <p className="mt-1">API Prefix: {moduleSpec?.expectedApiPrefix}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function CustomerIntelligencePage() {
  return (
    <React.Suspense fallback={<LoadingState title="Loading Customer Intelligence..." />}>
      <CustomerIntelligenceContent />
    </React.Suspense>
  );
}
