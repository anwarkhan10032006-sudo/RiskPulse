"use client";

import * as React from "react";
import { Activity, Briefcase, ShieldCheck } from "lucide-react";
import { TransactionMonitoringView } from "@/features/transaction-monitoring";
import { cn } from "@/lib/utils";
import { CaseManagementView } from "./cases/CaseManagementView";
import { RecommendationsView } from "./recommendations/RecommendationsView";

type WorkbenchTab = "transactions" | "cases" | "recommendations";

export interface FraudIntelligenceWorkbenchProps {
  initialCustomerId?: string;
  initialInvestigationId?: string;
}

const TABS: Array<{
  id: WorkbenchTab;
  label: string;
  icon: typeof Activity;
}> = [
  { id: "transactions", label: "Transaction Monitoring", icon: Activity },
  { id: "cases", label: "Investigation & Cases", icon: Briefcase },
  {
    id: "recommendations",
    label: "Verification Recommendations",
    icon: ShieldCheck,
  },
];

/**
 * Composition layer for Person 4's Phase 2 Fraud Intelligence modules.
 * Designed to mount inside Person 1's /fraud-intelligence integration host.
 */
export function FraudIntelligenceWorkbench({
  initialCustomerId,
  initialInvestigationId,
}: FraudIntelligenceWorkbenchProps) {
  const [activeTab, setActiveTab] = React.useState<WorkbenchTab>(
    initialInvestigationId ? "cases" : "transactions",
  );
  const [selectedCaseId, setSelectedCaseId] = React.useState<
    string | undefined
  >(initialInvestigationId || undefined);

  const handleOpenCase = React.useCallback((caseId: string) => {
    setSelectedCaseId(caseId);
    setActiveTab("cases");
  }, []);

  const handleOpenTransaction = React.useCallback(() => {
    setActiveTab("transactions");
  }, []);

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Fraud Intelligence Modules"
        className="flex flex-wrap gap-2 border-b border-rp-border pb-3"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
                isActive
                  ? "border-rp-primary/50 bg-rp-primary/15 text-rp-text"
                  : "border-rp-border bg-rp-card text-rp-text-secondary hover:text-rp-text",
              )}
            >
              <Icon className="h-3.5 w-3.5 text-rp-primary" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "transactions" ? (
        <TransactionMonitoringView
          initialCustomerId={initialCustomerId}
          onOpenCase={handleOpenCase}
        />
      ) : null}

      {activeTab === "cases" ? (
        <CaseManagementView
          initialInvestigationId={selectedCaseId}
          initialCustomerId={initialCustomerId}
          onOpenTransaction={handleOpenTransaction}
        />
      ) : null}

      {activeTab === "recommendations" ? (
        <RecommendationsView
          initialCustomerId={initialCustomerId}
          onOpenTransaction={handleOpenTransaction}
        />
      ) : null}
    </div>
  );
}
