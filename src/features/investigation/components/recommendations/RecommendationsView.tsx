"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Info,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { RiskBadge } from "@/components/shared/RiskBadge";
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
import { Input } from "@/components/ui/input";
import type { RiskLevel } from "@/types/risk";
import { useRecommendations } from "../../hooks/useRecommendations";
import type {
  RecommendationDecisionStatus,
  VerificationActionType,
} from "../../types";
import { IndicatorList } from "../shared/IndicatorList";

interface RecommendationsViewProps {
  initialCustomerId?: string;
  onOpenTransaction?: (transactionId: string) => void;
}

const ACTION_LABELS: Record<VerificationActionType, string> = {
  step_up_liveness: "Step-Up Liveness Verification",
  document_recheck: "Document Re-Verification",
  manual_review: "Manual Investigator Review",
  customer_outreach: "Customer Outreach & Confirmation",
};

const DECISION_BADGE: Record<
  RecommendationDecisionStatus,
  { label: string; variant: "warning" | "success" | "neutral" }
> = {
  pending: { label: "Pending Review", variant: "warning" },
  accepted: { label: "Accepted", variant: "success" },
  dismissed: { label: "Dismissed", variant: "neutral" },
};

export function RecommendationsView({
  initialCustomerId,
  onOpenTransaction,
}: RecommendationsViewProps) {
  const {
    items,
    isSynthetic,
    loading,
    error,
    filters,
    setFilters,
    refresh,
    submittingId,
    actionMessage,
    recordDecision,
  } = useRecommendations({ initialCustomerId });

  const resetFilters = () => {
    setFilters({
      search: "",
      status: "all",
      priority: "all",
      customerId: undefined,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isSynthetic ? <SyntheticDataBadge /> : null}
          {filters.customerId ? (
            <Badge variant="info" className="gap-1.5">
              <span>Customer: {filters.customerId}</span>
              <button
                type="button"
                aria-label="Clear customer filter"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, customerId: undefined }))
                }
                className="hover:text-rp-text"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ) : null}
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
          <span>Refresh</span>
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
        <span>
          Recommendations are <strong className="text-rp-text">advisory only</strong>{" "}
          and derived from available risk indicators. RiskPulse never automatically
          blocks accounts or declares a customer guilty.
        </span>
      </div>

      {actionMessage ? (
        <div
          role="status"
          className={
            actionMessage.type === "error"
              ? "rounded-md border border-rp-critical/40 bg-rp-critical/10 px-3 py-2 text-xs text-rp-critical"
              : "rounded-md border border-rp-success/40 bg-rp-success/10 px-3 py-2 text-xs text-emerald-300"
          }
        >
          {actionMessage.text}
        </div>
      ) : null}

      <Card>
        <CardContent className="pt-5">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-rp-text-secondary" />
              <Input
                value={filters.search}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, search: e.target.value }))
                }
                placeholder="Search ID, customer, account, rationale..."
                className="pl-9"
                aria-label="Search verification recommendations"
              />
            </div>

            <select
              aria-label="Filter recommendations by decision status"
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  status: e.target.value as RecommendationDecisionStatus | "all",
                }))
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              <option value="all">All Decision States</option>
              <option value="pending">Pending Review</option>
              <option value="accepted">Accepted</option>
              <option value="dismissed">Dismissed</option>
            </select>

            <select
              aria-label="Filter recommendations by priority"
              value={filters.priority}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  priority: e.target.value as RiskLevel | "all",
                }))
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              <option value="all">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState
          title="Loading verification recommendations..."
          description="Fetching advisory step-up and review recommendations."
        />
      ) : error ? (
        <ErrorState
          title="Unable to load recommendations"
          message={error}
          onRetry={refresh}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching recommendations"
          description="Adjust your search or status/priority filters to view other recommendations."
          action={
            <Button variant="outline" size="sm" onClick={resetFilters}>
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((rec) => {
            const decisionMeta = DECISION_BADGE[rec.status];
            const isSubmitting = submittingId === rec.id;

            return (
              <Card key={rec.id}>
                <CardHeader className="space-y-2 border-b border-rp-border">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-rp-primary">
                        {rec.id}
                      </span>
                      <RiskBadge level={rec.priority} />
                      <Badge variant={decisionMeta.variant}>
                        {decisionMeta.label}
                      </Badge>
                      {rec.confidence !== undefined ? (
                        <Badge variant="info">
                          {Math.round(rec.confidence * 100)}% confidence
                        </Badge>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-rp-text-secondary">
                      {new Date(rec.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <CardTitle className="text-base">
                    {ACTION_LABELS[rec.recommendedAction]}
                  </CardTitle>
                  <CardDescription>
                    Customer: {rec.customerId} · Account: {rec.targetAccountId}
                    {rec.transactionId ? ` · Tx: ${rec.transactionId}` : ""}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 pt-4">
                  <p className="text-xs leading-relaxed text-rp-text">
                    {rec.rationale}
                  </p>

                  <div className="space-y-2">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                      Supporting Evidence ({rec.indicators.length})
                    </h4>
                    <IndicatorList indicators={rec.indicators} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rp-border pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/customers/${encodeURIComponent(rec.customerId)}`}>
                          <span>Customer</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      {rec.transactionId && onOpenTransaction ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onOpenTransaction(rec.transactionId!)}
                        >
                          View {rec.transactionId}
                        </Button>
                      ) : null}
                    </div>

                    {rec.status === "pending" ? (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() =>
                            void recordDecision(rec.id, "dismissed", rec.caseId)
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Dismiss</span>
                        </Button>
                        <Button
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() =>
                            void recordDecision(rec.id, "accepted", rec.caseId)
                          }
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Accept</span>
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
