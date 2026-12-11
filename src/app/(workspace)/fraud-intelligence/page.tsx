"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Fingerprint, Lock } from "lucide-react";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { FraudIntelligenceWorkbench } from "@/features/investigation";

function FraudIntelligenceContent() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
  const investigationId = searchParams.get("investigationId") ?? "";
  const { user } = useAuth();

  if (user.role === "Analyst") {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Fraud Intelligence & Investigation"
          description="Role-restricted investigation workbench."
          badge={
            <Badge variant="warning">Restricted to Investigator &amp; Admin</Badge>
          }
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
        description="Real-time transaction monitoring, case management, cross-account signals, and verification recommendations."
        badge={<Badge variant="default">Person 4 Module Active</Badge>}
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

      <FraudIntelligenceWorkbench
        initialCustomerId={customerId || undefined}
        initialInvestigationId={investigationId || undefined}
      />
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
