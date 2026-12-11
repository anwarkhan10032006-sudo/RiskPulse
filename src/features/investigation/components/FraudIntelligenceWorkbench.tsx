"use client";

import * as React from "react";
import {
  Activity,
  Bot,
  Briefcase,
  Clock,
  GitFork,
  Link2,
  Network,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TransactionMonitoringView } from "@/features/transaction-monitoring";
import { cn } from "@/lib/utils";
import {
  connectAlertSocket,
  getRealtimeAlertStatus,
  type RealtimeStatusInfo,
} from "@/services/notifications/realtime";
import type { AlertItem } from "@/types/risk";
import { CaseManagementView } from "./cases/CaseManagementView";
import { InvestigationCopilotView } from "./copilot/InvestigationCopilotView";
import { CrossAccountLinkageView } from "./linkage/CrossAccountLinkageView";
import { MuleDetectionView } from "./mules/MuleDetectionView";
import { FraudNetworkView } from "./network/FraudNetworkView";
import { RecommendationsView } from "./recommendations/RecommendationsView";
import { AttackReplayView } from "./replay/AttackReplayView";

type WorkbenchTab =
  | "transactions"
  | "cases"
  | "recommendations"
  | "linkage"
  | "network"
  | "mules"
  | "replay"
  | "copilot";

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
  { id: "linkage", label: "Cross-Account Linkage", icon: Link2 },
  { id: "network", label: "Fraud Network", icon: Network },
  { id: "mules", label: "Mule Flow Analysis", icon: GitFork },
  { id: "replay", label: "Attack Replay", icon: Clock },
  { id: "copilot", label: "AI Copilot", icon: Bot },
];

/**
 * Integrated Fraud Intelligence & Investigation Workbench (Person 4).
 * Mounts inside Person 1's /fraud-intelligence route host.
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
  const [selectedCustomerId, setSelectedCustomerId] = React.useState<
    string | undefined
  >(initialCustomerId || undefined);

  const [realtimeStatus, setRealtimeStatus] = React.useState<RealtimeStatusInfo>(
    () => getRealtimeAlertStatus(),
  );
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
      onStatusChange: setRealtimeStatus,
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

  const handleOpenNetwork = React.useCallback((customerId: string) => {
    setSelectedCustomerId(customerId);
    setActiveTab("network");
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant="neutral" className="gap-1.5">
          <Radio className="h-3 w-3 text-rp-primary" />
          <span>{realtimeStatus.label}</span>
        </Badge>
        {liveAlertBanner ? (
          <div className="flex items-center gap-2 rounded-md border border-rp-warning/40 bg-rp-warning/10 px-3 py-1.5 text-xs text-rp-text">
            <span>
              Live Alert: <strong>{liveAlertBanner.title}</strong>
            </span>
            <button
              type="button"
              onClick={() => setLiveAlertBanner(null)}
              className="text-[11px] text-rp-text-secondary underline hover:text-rp-text"
            >
              Dismiss
            </button>
          </div>
        ) : null}
      </div>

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
                "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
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

      {activeTab === "linkage" ? (
        <CrossAccountLinkageView
          initialCustomerId={selectedCustomerId}
          onOpenNetwork={handleOpenNetwork}
        />
      ) : null}

      {activeTab === "network" ? (
        <FraudNetworkView
          initialCustomerId={selectedCustomerId}
          onOpenCase={handleOpenCase}
        />
      ) : null}

      {activeTab === "mules" ? (
        <MuleDetectionView
          initialCustomerId={selectedCustomerId}
          onOpenCase={handleOpenCase}
        />
      ) : null}

      {activeTab === "replay" ? (
        <AttackReplayView
          initialCustomerId={selectedCustomerId}
          initialInvestigationId={selectedCaseId}
          onOpenCase={handleOpenCase}
        />
      ) : null}

      {activeTab === "copilot" ? (
        <InvestigationCopilotView
          initialCustomerId={selectedCustomerId}
          initialInvestigationId={selectedCaseId}
          contextSnapshot={{
            caseSummary: selectedCaseId
              ? `Active investigation ${selectedCaseId}`
              : undefined,
            linkedAccounts: selectedCustomerId ? [selectedCustomerId] : undefined,
          }}
        />
      ) : null}
    </div>
  );
}
