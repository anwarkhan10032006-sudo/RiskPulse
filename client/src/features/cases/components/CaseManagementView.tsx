"use client";

import * as React from "react";
import { RefreshCw, Search, X } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { RiskLevel } from "@/types/risk";
import { useCases } from "../hooks/useCases";
import type { CaseWorkflowStatus } from "@/features/fraud-intelligence/types";
import { CaseDetailPanel } from "./CaseDetailPanel";
import { CaseStatusBadge } from "./CaseStatusBadge";

interface CaseManagementViewProps {
  initialInvestigationId?: string;
  initialCustomerId?: string;
  onOpenTransaction?: (transactionId: string) => void;
}

const STATUS_OPTIONS: Array<{ value: CaseWorkflowStatus | "all"; label: string }> = [
  { value: "all", label: "All Statuses" },
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "escalated", label: "Escalated" },
  { value: "closed_cleared", label: "Closed (Cleared)" },
  { value: "closed_confirmed", label: "Closed (Confirmed)" },
];

const PRIORITY_OPTIONS: Array<{ value: RiskLevel | "all"; label: string }> = [
  { value: "all", label: "All Priorities" },
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

export function CaseManagementView({
  initialInvestigationId,
  initialCustomerId,
  onOpenTransaction,
}: CaseManagementViewProps) {
  const {
    cases,
    selectedCase,
    selectedCaseId,
    setSelectedCaseId,
    isSynthetic,
    loading,
    error,
    filters,
    setFilters,
    refresh,
    actionLoading,
    actionMessage,
    clearActionMessage,
    assignees,
    updateStatus,
    updateCaseDetails,
    attachEvidence,
    submitReview,
    downloadCaseReport,
    addNote,
  } = useCases({ initialInvestigationId, initialCustomerId });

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
        <Button
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
          <span>Refresh Queue</span>
        </Button>
      </div>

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
                placeholder="Search case ID, customer ID, title..."
                className="pl-9"
                aria-label="Search investigation cases"
              />
            </div>

            <select
              aria-label="Filter cases by status"
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  status: e.target.value as CaseWorkflowStatus | "all",
                }))
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter cases by priority"
              value={filters.priority}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  priority: e.target.value as RiskLevel | "all",
                }))
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState
          title="Loading investigation cases..."
          description="Fetching case queue, evidence indicators, and audit logs."
        />
      ) : error ? (
        <ErrorState
          title="Unable to load investigation cases"
          message={error}
          onRetry={refresh}
        />
      ) : cases.length === 0 ? (
        <EmptyState
          title="No matching investigation cases"
          description="Adjust your search, status, or priority filters to view other cases."
          action={
            <Button variant="outline" size="sm" onClick={resetFilters}>
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:sticky lg:top-20 lg:col-span-5 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-rp-border p-5">
                <CardTitle className="text-sm font-semibold">Case Queue</CardTitle>
                <Badge variant="neutral" className="text-[11px] tabular-nums">
                  {cases.length} {cases.length === 1 ? "case" : "cases"}
                </Badge>
              </CardHeader>
              <table className="w-full table-fixed caption-bottom text-left text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[33%] px-3 py-2.5 text-[11px]">
                      Case
                    </TableHead>
                    <TableHead className="w-[24%] px-2.5 py-2.5 text-[11px]">
                      Customer
                    </TableHead>
                    <TableHead className="w-[19%] px-2 py-2.5 text-[11px]">
                      Priority
                    </TableHead>
                    <TableHead className="w-[24%] px-2 py-2.5 text-[11px]">
                      Status
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cases.map((item) => {
                    const isSelected = item.caseId === selectedCaseId;
                    return (
                      <TableRow
                        key={item.caseId}
                        className={
                          isSelected
                            ? "cursor-pointer bg-rp-primary/10"
                            : "cursor-pointer"
                        }
                        onClick={() => {
                          clearActionMessage();
                          setSelectedCaseId(item.caseId);
                        }}
                      >
                        <TableCell className="px-3 py-3 align-top">
                          <div className="truncate font-mono text-xs font-semibold text-rp-primary">
                            {item.caseId}
                          </div>
                          <div className="truncate text-xs font-medium text-rp-text">
                            {item.title}
                          </div>
                          <div className="truncate text-[11px] text-rp-text-secondary">
                            Created {new Date(item.createdAt).toLocaleDateString()}
                          </div>
                        </TableCell>
                        <TableCell className="px-2.5 py-3 align-top">
                          <div className="truncate text-xs font-medium text-rp-text">
                            {item.customerName}
                          </div>
                          <div
                            className="max-w-[140px] truncate font-mono text-[11px] text-rp-text-secondary"
                            title={item.customerId}
                          >
                            {item.customerId}
                          </div>
                        </TableCell>
                        <TableCell className="px-2 py-3 align-middle">
                          <RiskBadge
                            level={item.severity}
                            compact
                            className="px-2 py-0.5 text-[11px]"
                          />
                        </TableCell>
                        <TableCell className="px-2 py-3 align-middle">
                          <CaseStatusBadge
                            status={item.status}
                            className="px-2 py-0.5 text-[11px]"
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </table>
            </Card>
          </div>

          <div className="min-w-0 lg:col-span-7">
            <CaseDetailPanel
              caseItem={selectedCase}
              assignees={assignees}
              actionLoading={actionLoading}
              actionMessage={actionMessage}
              onUpdateStatus={updateStatus}
              onUpdateDetails={updateCaseDetails}
              onAttachEvidence={attachEvidence}
              onSubmitReview={submitReview}
              onDownloadReport={downloadCaseReport}
              onAddNote={addNote}
              onOpenTransaction={onOpenTransaction}
            />
          </div>
        </div>
      )}
    </div>
  );
}
