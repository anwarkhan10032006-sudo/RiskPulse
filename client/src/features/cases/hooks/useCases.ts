"use client";

import * as React from "react";
import {
  addInvestigationCaseNote,
  attachCaseEvidence,
  exportCaseReport,
  fetchCaseAssignees,
  fetchInvestigationCases,
  submitSupervisorReview,
  updateInvestigationCaseDetails,
  updateInvestigationCaseStatus,
} from "@/features/fraud-intelligence/services/investigationApi";
import type { CaseWorkflowStatus, InvestigationCase } from "@/features/fraud-intelligence/types";

export interface UseCasesOptions {
  initialInvestigationId?: string;
  initialCustomerId?: string;
}

export interface CaseFilters {
  search: string;
  status: CaseWorkflowStatus | "all";
  priority: InvestigationCase["severity"] | "all";
  customerId?: string;
}

export function useCases(options: UseCasesOptions = {}) {
  const { initialInvestigationId, initialCustomerId } = options;

  // investigationId takes priority over customerId when both are provided
  const [filters, setFilters] = React.useState<CaseFilters>({
    search: "",
    status: "all",
    priority: "all",
    customerId:
      !initialInvestigationId && initialCustomerId
        ? initialCustomerId
        : undefined,
  });

  const [cases, setCases] = React.useState<InvestigationCase[]>([]);
  const [assignees, setAssignees] = React.useState<
    Array<{ id: string; name: string; email: string; role: string }>
  >([]);
  const [selectedCaseId, setSelectedCaseId] = React.useState<string | null>(
    initialInvestigationId || null,
  );
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  const [actionLoading, setActionLoading] = React.useState(false);
  const [actionMessage, setActionMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;

    void fetchCaseAssignees()
      .then((list) => {
        if (active) setAssignees(list);
      })
      .catch(() => {});

    void fetchInvestigationCases()
      .then((result) => {
        if (!active) return;
        setCases(result.items);
        setIsSynthetic(result.isSynthetic);
        setError(null);

        setSelectedCaseId((current) => {
          if (initialInvestigationId) {
            const matched = result.items.find(
              (c) =>
                c.caseId.toLowerCase() === initialInvestigationId.toLowerCase() ||
                c.id.toLowerCase() === initialInvestigationId.toLowerCase(),
            );
            if (matched) return matched.caseId;
          }
          if (current && result.items.some((c) => c.caseId === current)) {
            return current;
          }
          if (initialCustomerId) {
            const byCustomer = result.items.find(
              (c) => c.customerId.toLowerCase() === initialCustomerId.toLowerCase(),
            );
            if (byCustomer) return byCustomer.caseId;
          }
          return result.items[0]?.caseId ?? null;
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load investigation cases.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialInvestigationId, initialCustomerId, refreshTick]);

  const filteredCases = React.useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return cases.filter((c) => {
      if (filters.status !== "all" && c.status !== filters.status) return false;
      if (filters.priority !== "all" && c.severity !== filters.priority) return false;
      if (
        filters.customerId &&
        c.customerId.toLowerCase() !== filters.customerId.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const haystack = `${c.caseId} ${c.customerId} ${c.customerName} ${c.title}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [cases, filters]);

  const selectedCase = React.useMemo(
    () => cases.find((c) => c.caseId === selectedCaseId) ?? null,
    [cases, selectedCaseId],
  );

  const refresh = React.useCallback(() => {
    setLoading(true);
    setActionMessage(null);
    setRefreshTick((t) => t + 1);
  }, []);

  const updateStatus = React.useCallback(
    async (caseId: string, status: CaseWorkflowStatus, reason?: string) => {
      setActionLoading(true);
      setActionMessage(null);
      try {
        const res = await updateInvestigationCaseStatus(caseId, status, reason);
        setCases((prev) =>
          prev.map((c) =>
            c.caseId === caseId
              ? {
                  ...c,
                  status,
                  escalationReason:
                    status === "escalated" ? reason ?? c.escalationReason : c.escalationReason,
                  closureReason:
                    status.startsWith("closed_") ? reason ?? c.closureReason : c.closureReason,
                  updatedAt: new Date().toISOString(),
                }
              : c,
          ),
        );
        setActionMessage({
          type: "success",
          text: res.isSynthetic
            ? `Status updated to "${status.replace("_", " ")}" in local synthetic demo mode (not persisted to backend).`
            : `Case ${caseId} status updated to "${status.replace("_", " ")}".`,
        });
        setRefreshTick((t) => t + 1);
      } catch (err) {
        setActionMessage({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "Failed to update case status.",
        });
      } finally {
        setActionLoading(false);
      }
    },
    [],
  );

  const updateCaseDetails = React.useCallback(
    async (
      caseId: string,
      patch: Parameters<typeof updateInvestigationCaseDetails>[1],
    ) => {
      setActionLoading(true);
      setActionMessage(null);
      try {
        await updateInvestigationCaseDetails(caseId, patch);
        setActionMessage({
          type: "success",
          text: `Case ${caseId} workflow details saved.`,
        });
        setRefreshTick((t) => t + 1);
      } catch (err) {
        setActionMessage({
          type: "error",
          text:
            err instanceof Error ? err.message : "Failed to update case details.",
        });
      } finally {
        setActionLoading(false);
      }
    },
    [],
  );

  const attachEvidence = React.useCallback(
    async (
      caseId: string,
      payload: Parameters<typeof attachCaseEvidence>[1],
    ) => {
      setActionLoading(true);
      setActionMessage(null);
      try {
        await attachCaseEvidence(caseId, payload);
        setActionMessage({
          type: "success",
          text: `Evidence "${payload.title}" attached to ${caseId}.`,
        });
        setRefreshTick((t) => t + 1);
      } catch (err) {
        setActionMessage({
          type: "error",
          text:
            err instanceof Error ? err.message : "Failed to attach evidence.",
        });
      } finally {
        setActionLoading(false);
      }
    },
    [],
  );

  const submitReview = React.useCallback(
    async (
      caseId: string,
      payload: Parameters<typeof submitSupervisorReview>[1],
    ) => {
      setActionLoading(true);
      setActionMessage(null);
      try {
        await submitSupervisorReview(caseId, payload);
        setActionMessage({
          type: "success",
          text: `Supervisor review (${payload.reviewStatus}) saved.`,
        });
        setRefreshTick((t) => t + 1);
      } catch (err) {
        setActionMessage({
          type: "error",
          text:
            err instanceof Error ? err.message : "Failed to submit supervisor review.",
        });
      } finally {
        setActionLoading(false);
      }
    },
    [],
  );

  const downloadCaseReport = React.useCallback(async (caseId: string) => {
    setActionLoading(true);
    setActionMessage(null);
    try {
      const report = await exportCaseReport(caseId);
      const blob = new Blob([report.content], { type: report.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = report.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setActionMessage({
        type: "success",
        text: `Downloaded ${report.filename}.`,
      });
    } catch (err) {
      setActionMessage({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to generate case report.",
      });
    } finally {
      setActionLoading(false);
    }
  }, []);

  const addNote = React.useCallback(
    async (caseId: string, content: string, author: string) => {
      const trimmed = content.trim();
      if (!trimmed) return;

      setActionLoading(true);
      setActionMessage(null);
      try {
        const res = await addInvestigationCaseNote(caseId, trimmed, author);
        setCases((prev) =>
          prev.map((c) =>
            c.caseId === caseId
              ? {
                  ...c,
                  notes: [...c.notes, res.note],
                  updatedAt: new Date().toISOString(),
                }
              : c,
          ),
        );
        setActionMessage({
          type: "success",
          text: res.isSynthetic
            ? "Note added in local synthetic demo mode (not persisted to backend)."
            : "Investigator note saved.",
        });
      } catch (err) {
        setActionMessage({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "Failed to save investigator note.",
        });
      } finally {
        setActionLoading(false);
      }
    },
    [],
  );

  return {
    cases: filteredCases,
    allCaseCount: cases.length,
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
    clearActionMessage: () => setActionMessage(null),
    assignees,
    updateStatus,
    updateCaseDetails,
    attachEvidence,
    submitReview,
    downloadCaseReport,
    addNote,
  };
}
