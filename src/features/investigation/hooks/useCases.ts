"use client";

import * as React from "react";
import {
  addInvestigationCaseNote,
  fetchInvestigationCases,
  updateInvestigationCaseStatus,
} from "../services/investigationApi";
import type { CaseWorkflowStatus, InvestigationCase } from "../types";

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
    async (caseId: string, status: CaseWorkflowStatus) => {
      setActionLoading(true);
      setActionMessage(null);
      try {
        const res = await updateInvestigationCaseStatus(caseId, status);
        setCases((prev) =>
          prev.map((c) =>
            c.caseId === caseId
              ? { ...c, status, updatedAt: new Date().toISOString() }
              : c,
          ),
        );
        setActionMessage({
          type: "success",
          text: res.isSynthetic
            ? `Status updated to "${status.replace("_", " ")}" in local synthetic demo mode (not persisted to backend).`
            : `Case ${caseId} status updated to "${status.replace("_", " ")}".`,
        });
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
    updateStatus,
    addNote,
  };
}
