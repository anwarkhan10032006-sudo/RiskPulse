"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Fingerprint,
  Laptop,
  Network,
  ShieldAlert,
} from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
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
import { useAuth } from "@/contexts/AuthContext";
import { fetchCustomerById } from "@/services/api/riskpulse";
import type { CustomerSummary } from "@/types/risk";

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const customerId = params?.id ?? "";
  const { user, appPrefs } = useAuth();

  const [customer, setCustomer] = React.useState<CustomerSummary | null>(null);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadCustomer = React.useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchCustomerById(customerId);
      setCustomer(result.customer);
      setIsSynthetic(result.isSynthetic);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to fetch customer profile.",
      );
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  React.useEffect(() => {
    if (!customerId) return;
    let active = true;
    void fetchCustomerById(customerId)
      .then((result) => {
        if (active) {
          setCustomer(result.customer);
          setIsSynthetic(result.isSynthetic);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to fetch customer profile.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerId]);

  if (loading) {
    return <LoadingState title={`Loading profile for ${customerId}...`} />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadCustomer()} />;
  }

  if (!customer) {
    return (
      <EmptyState
        title={`Customer "${customerId}" not found`}
        description="Verify the customer ID or return to the monitored customer directory."
        action={
          <Button asChild size="sm">
            <Link href="/customers">Back to Customers</Link>
          </Button>
        }
      />
    );
  }

  const canInvestigate = user.role === "Admin" || user.role === "Investigator";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${customer.name} (${customer.id})`}
        description="Explainable risk profile, device telemetry, and recent customer activity."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge level={customer.riskLevel} score={customer.riskScore} />
            <StatusBadge status={customer.accountStatus} />
            {isSynthetic && appPrefs.showSyntheticBadges ? (
              <SyntheticDataBadge />
            ) : null}
          </div>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/customers">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All Customers</span>
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link
                href={`/customer-intelligence?customerId=${encodeURIComponent(customer.id)}`}
              >
                <Fingerprint className="h-3.5 w-3.5" />
                <span>Customer Intelligence (P3)</span>
              </Link>
            </Button>
            {canInvestigate ? (
              <Button asChild size="sm">
                <Link
                  href={`/fraud-intelligence?customerId=${encodeURIComponent(customer.id)}`}
                >
                  <Network className="h-3.5 w-3.5" />
                  <span>Investigate (P4)</span>
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Profile Metadata</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-rp-text-muted">Customer ID</span>
              <span className="font-mono text-rp-text">{customer.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-rp-text-muted">Registration Date</span>
              <span className="text-rp-text">{customer.registeredAt}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-rp-text-muted">Contact</span>
              <span className="text-rp-text">{customer.email ?? "Redacted"}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Laptop className="h-4 w-4 text-rp-primary" />
              <span>Device Posture</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <p className="text-rp-text">{customer.deviceSummary}</p>
            <p className="text-rp-text-secondary">
              Last activity: {new Date(customer.lastActivityAt).toLocaleString()}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldAlert className="h-4 w-4 text-rp-warning" />
              <span>Risk Assessment Note</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-rp-text-secondary">
            Risk score ({customer.riskScore}/100) reflects weighted telemetry
            indicators requiring review, not confirmed fraudulent intent.
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Supporting Risk Indicators</CardTitle>
            <CardDescription>
              Explainable signals contributing to this customer&apos;s risk tier
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {(customer.indicators ?? []).length === 0 ? (
              <p className="text-xs text-rp-text-secondary">
                No elevated risk indicators recorded.
              </p>
            ) : (
              (customer.indicators ?? []).map((ind) => (
                <div
                  key={ind.id}
                  className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-rp-text">
                      {ind.label}
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge variant="neutral" className="capitalize">
                        {ind.category}
                      </Badge>
                      <RiskBadge level={ind.severity} />
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-rp-text-secondary">
                    {ind.description}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Customer Activity</CardTitle>
            <CardDescription>
              Latest observed authentication, beneficiary, and payment events
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {(customer.activities ?? []).length === 0 ? (
              <p className="text-xs text-rp-text-secondary">
                No recent activity events available.
              </p>
            ) : (
              (customer.activities ?? []).map((act) => (
                <div
                  key={act.id}
                  className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-rp-text">
                      {act.eventType}
                    </span>
                    <Badge variant={act.flagged ? "warning" : "success"}>
                      {act.flagged ? "Flagged Signal" : "Baseline"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-rp-text-secondary">
                    {act.description}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-rp-text-muted">
                    <span>
                      {act.amount !== undefined
                        ? `${act.currency ?? "USD"} ${act.amount.toLocaleString()}`
                        : "Non-monetary event"}
                      {act.location ? ` · ${act.location}` : ""}
                    </span>
                    <span>{new Date(act.timestamp).toLocaleString()}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
