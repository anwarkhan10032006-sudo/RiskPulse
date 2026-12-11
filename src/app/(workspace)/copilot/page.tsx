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
import { InvestigationCopilotView } from "@/features/investigation/components/copilot/InvestigationCopilotView";

function CopilotPageContent() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
  const investigationId = searchParams.get("investigationId") ?? "";
  const { user } = useAuth();

  if (user.role === "Analyst") {
    return (
      <div className="space-y-6">
        <PageHeader
          title="AI Investigation Copilot"
          description="Evidence-grounded assistant for cases, customers, transactions, and notes."
          badge={<Badge variant="warning">Restricted to Investigator &amp; Admin</Badge>}
        />
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="mb-3 h-8 w-8 text-rp-warning" />
            <p className="text-sm font-semibold text-rp-text">
              Investigation Copilot Requires Investigator or Admin Role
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
        title="AI Investigation Copilot"
        description="Queries verified PostgreSQL facts, signal inferences, missing evidence gaps, and recommended checks."
        badge={<Badge variant="default">Grounded Assistant</Badge>}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/fraud-intelligence">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Fraud Investigation</span>
            </Link>
          </Button>
        }
      />

      <InvestigationCopilotView
        initialCustomerId={customerId || undefined}
        initialInvestigationId={investigationId || undefined}
      />
    </div>
  );
}

export default function CopilotPage() {
  return (
    <React.Suspense fallback={<LoadingState title="Loading Investigation Copilot..." />}>
      <CopilotPageContent />
    </React.Suspense>
  );
}
