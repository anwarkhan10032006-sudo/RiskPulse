"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { FraudNetworkView } from "@/features/investigation/components/network/FraudNetworkView";

function FraudNetworkPageContent() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
  const { user } = useAuth();

  if (user.role === "Analyst") {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Fraud Network Intelligence"
          description="Multi-entity relationship graph, hub identification & community clustering."
          badge={<Badge variant="warning">Restricted to Investigator &amp; Admin</Badge>}
        />
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="mb-3 h-8 w-8 text-rp-warning" />
            <p className="text-sm font-semibold text-rp-text">
              Network Intelligence Requires Investigator or Admin Role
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
        title="Fraud Network Intelligence"
        description="Interactive account, device, IP, beneficiary, and transaction correlation graph with hub detection and exportable evidence."
        badge={<Badge variant="default">Multi-Entity Graph</Badge>}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={customerId ? `/customers/${customerId}` : "/fraud-intelligence"}>
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{customerId ? "Back to Customer" : "Fraud Workbench"}</span>
            </Link>
          </Button>
        }
      />

      <FraudNetworkView initialCustomerId={customerId || undefined} />
    </div>
  );
}

export default function FraudNetworkPage() {
  return (
    <React.Suspense fallback={<LoadingState title="Loading Fraud Network..." />}>
      <FraudNetworkPageContent />
    </React.Suspense>
  );
}
