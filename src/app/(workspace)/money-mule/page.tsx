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
import { MuleDetectionView } from "@/features/investigation/components/mules/MuleDetectionView";

function MoneyMulePageContent() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
  const { user } = useAuth();

  if (user.role === "Analyst") {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Money Mule Detection Engine"
          description="Source-to-destination fund flow, intermediary concentration, and pass-through analysis."
          badge={<Badge variant="warning">Restricted to Investigator &amp; Admin</Badge>}
        />
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="mb-3 h-8 w-8 text-rp-warning" />
            <p className="text-sm font-semibold text-rp-text">
              Mule Detection Engine Requires Investigator or Admin Role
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
        title="Money Mule Detection Engine"
        description="Detects multi-source incoming concentration, rapid pass-through dispersion, shared beneficiary hubs, and layered chains."
        badge={<Badge variant="default">Graph + Flow Engine</Badge>}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/fraud-network">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Fraud Network Graph</span>
            </Link>
          </Button>
        }
      />

      <MuleDetectionView initialCustomerId={customerId || undefined} />
    </div>
  );
}

export default function MoneyMulePage() {
  return (
    <React.Suspense fallback={<LoadingState title="Loading Mule Detection Engine..." />}>
      <MoneyMulePageContent />
    </React.Suspense>
  );
}
