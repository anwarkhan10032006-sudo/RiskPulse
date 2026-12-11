"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/features/auth";
import { InvestigationCopilotView } from "@/features/fraud-intelligence/components/copilot/InvestigationCopilotView";

function CopilotPageContent() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") ?? "";
  const investigationId = searchParams.get("investigationId") ?? "";
  const { user } = useAuth();

  if (user.role === "Analyst") {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Investigation Copilot"
          description="Ask a question to analyse RiskPulse customers, transactions, connections, and cases."
          badge={
            <Badge variant="warning">Restricted to Investigator &amp; Admin</Badge>
          }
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
    <InvestigationCopilotView
      initialCustomerId={customerId || undefined}
      initialInvestigationId={investigationId || undefined}
    />
  );
}

export default function CopilotPage() {
  return (
    <React.Suspense
      fallback={<LoadingState title="Loading Investigation Copilot..." />}
    >
      <CopilotPageContent />
    </React.Suspense>
  );
}
