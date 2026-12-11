"use client";

import * as React from "react";
import {
  Activity,
  Briefcase,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { TransactionMonitoringView } from "@/features/transaction-monitoring";
import { cn } from "@/lib/utils";
import { connectAlertSocket } from "@/features/alerts";
import type { AlertItem } from "@/types/risk";
import { CaseManagementView } from "@/features/cases";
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
  { id: "transactions", label: "Transactions", icon: Activity },
  { id: "cases", label: "Cases", icon: Briefcase },
  { id: "recommendations", label: "Recommendations", icon: ShieldCheck },
];

/**
 * Integrated Fraud Intelligence & Investigation Workbench (Person 4).
 * Mounts inside Person 1's /fraud-intelligence route host.
 */
export function FraudIntelligenceWorkbench({
  initialCustomerId,
  initialInvestigationId,
}: FraudIntelligenceWorkbenchProps) {
  const [activeTab, setActiveTab] = React.useState<WorkbenchTab>("cases");
  const [selectedCaseId, setSelectedCaseId] = React.useState<
    string | undefined
  >(initialInvestigationId || undefined);
  const selectedCustomerId = initialCustomerId || undefined;

  const [liveAlertBanner, setLiveAlertBanner] = React.useState<AlertItem | null>(
    null,
  );
  const seenEventsRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    const handleAlert = (alert: AlertItem) => {
      const dedupeKey = `${alert.id}:${alert.status}`;
      if (seenEventsRef.current.has(dedupeKey)) return;
      seenEventsRef.current.add(dedupeKey);
      setLiveAlertBanner(alert);
    };

    const disconnect = connectAlertSocket({
      onStatusChange: () => {},
      onAlertCreated: handleAlert,
      onAlertUpdated: handleAlert,
    });

    return () => {
      disconnect();
    };
  }, []);

  const handleOpenCase = React.useCallback((caseId: string) => {
    setSelectedCaseId(caseId);
    setActiveTab("cases");
  }, []);

  const handleOpenTransaction = React.useCallback(() => {
    setActiveTab("transactions");
  }, []);

  return (
    <div className="space-y-6">
      {liveAlertBanner ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rp-warning/40 bg-rp-warning/10 px-4 py-2.5 text-xs text-rp-text">
          <div className="flex items-center gap-2">
            <Radio className="h-3.5 w-3.5 text-rp-warning" />
            <span>
              Live Alert: <strong>{liveAlertBanner.title}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLiveAlertBanner(null)}
            className="text-[11px] text-rp-text-secondary underline hover:text-rp-text"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Fraud Intelligence Modules"
        className="flex flex-nowrap gap-2 overflow-x-auto border-b border-rp-border pb-3"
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
                "inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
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
          initialCustomerId={selectedCustomerId}
          onOpenCase={handleOpenCase}
        />
      ) : null}

      {activeTab === "cases" ? (
        <CaseManagementView
          initialInvestigationId={selectedCaseId}
          initialCustomerId={selectedCustomerId}
          onOpenTransaction={handleOpenTransaction}
        />
      ) : null}

      {activeTab === "recommendations" ? (
        <RecommendationsView
          initialCustomerId={selectedCustomerId}
          onOpenTransaction={handleOpenTransaction}
        />
      ) : null}
    </div>
  );
}
