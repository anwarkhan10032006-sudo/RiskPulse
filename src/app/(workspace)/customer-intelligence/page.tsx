"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Fingerprint, Network, ShieldCheck } from "lucide-react";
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

function CustomerIntelligenceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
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
  const canInvestigate = user.role === "Admin" || user.role === "Investigator";

  const moduleSpec = MODULE_INTEGRATION_POINTS.find(
    (m) => m.id === "customer-intelligence",
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Intelligence & Security"
        description="Shared integration host for Person 3's onboarding, identity verification, device posture, and behavioural modules."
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
              <Link href={customerId ? `/customers/${customerId}` : "/customers"}>
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{customerId ? "Back to Customer" : "Customer Directory"}</span>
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

      <Card className="border-rp-primary/40">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">
              {customer
                ? `Active Customer Context: ${customer.name} (${customer.id})`
                : "Customer Context Handoff"}
            </CardTitle>
            <CardDescription>
              {customer
                ? customer.deviceSummary
                : "Select a live customer below or navigate from Customer Overview."}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select customer context"
              value={customerId}
              onChange={(e) => {
                const next = e.target.value;
                router.replace(
                  next
                    ? `/customer-intelligence?customerId=${encodeURIComponent(next)}`
                    : "/customer-intelligence",
                );
              }}
              className="h-9 rounded-lg border border-rp-border bg-rp-sidebar px-3 text-xs text-rp-text"
            >
              <option value="">-- Select Customer --</option>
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
        {customer ? (
          <CardContent className="text-xs text-rp-text-secondary">
            Live backend context preserved ({customer.recentActivitySummary}). When{" "}
            <code className="text-rp-primary">origin/Customer-intelligence</code> is
            merged, <code className="text-rp-primary">src/features/customer-intelligence/</code>{" "}
            mounts directly into this route for{" "}
            <strong className="text-rp-text">{customer.id}</strong>.
          </CardContent>
        ) : null}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Fingerprint className="h-4 w-4 text-rp-primary" />
              <span>Person 3 Module Capabilities</span>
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
              <span>Integration Status &amp; Dependency Note</span>
            </CardTitle>
            <CardDescription>Branch boundary &amp; backend endpoint mapping</CardDescription>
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
