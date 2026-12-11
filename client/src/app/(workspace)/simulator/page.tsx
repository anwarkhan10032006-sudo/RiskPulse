"use client";

import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/features/auth";
import { AttackSimulatorView } from "@/features/simulator/AttackSimulatorView";

export default function SimulatorPage() {
  const { user } = useAuth();

  if (user.role === "Analyst") {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Attack Simulator"
          description="Choose a fraud scenario, run the simulation, and see whether RiskPulse detects it."
          badge={
            <Badge variant="warning">Restricted to Investigator &amp; Admin</Badge>
          }
        />
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="mb-3 h-8 w-8 text-rp-warning" />
            <p className="text-sm font-semibold text-rp-text">
              Attack Simulator Requires Investigator or Admin Role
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
    <React.Suspense
      fallback={<LoadingState title="Loading Attack Simulator..." />}
    >
      <AttackSimulatorView />
    </React.Suspense>
  );
}
