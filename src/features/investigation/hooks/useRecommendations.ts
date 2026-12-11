"use client";

import * as React from "react";
import {
  fetchVerificationRecommendations,
  submitRecommendationDecision,
} from "../services/investigationApi";
import type {
  RecommendationDecisionStatus,
  VerificationRecommendation,
} from "../types";

export interface UseRecommendationsOptions {
  initialCustomerId?: string;
}

export interface RecommendationFilters {
  search: string;
  status: RecommendationDecisionStatus | "all";
  priority: VerificationRecommendation["priority"] | "all";
  customerId?: string;
}

export function useRecommendations(options: UseRecommendationsOptions = {}) {
  const [filters, setFilters] = React.useState<RecommendationFilters>({
    search: "",
    status: "all",
    priority: "all",
    customerId: options.initialCustomerId || undefined,
  });

  const [items, setItems] = React.useState<VerificationRecommendation[]>([]);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  const [submittingId, setSubmittingId] = React.useState<string | null>(null);
  const [actionMessage, setActionMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;

    void fetchVerificationRecommendations()
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setIsSynthetic(result.isSynthetic);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load verification recommendations.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const filteredItems = React.useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return items.filter((item) => {
      if (filters.status !== "all" && item.status !== filters.status) {
        return false;
      }
      if (filters.priority !== "all" && item.priority !== filters.priority) {
        return false;
      }
      if (
        filters.customerId &&
        item.customerId.toLowerCase() !== filters.customerId.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const haystack = `${item.id} ${item.customerId} ${item.targetAccountId} ${item.transactionId ?? ""} ${item.rationale}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, filters]);

  const refresh = React.useCallback(() => {
    setLoading(true);
    setActionMessage(null);
    setRefreshTick((t) => t + 1);
  }, []);

  const recordDecision = React.useCallback(
    async (
      id: string,
      decision: Exclude<RecommendationDecisionStatus, "pending">,
      caseId?: string,
    ) => {
      setSubmittingId(id);
      setActionMessage(null);
      try {
        const res = await submitRecommendationDecision(id, decision, caseId);
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, status: decision } : item,
          ),
        );
        setActionMessage({
          type: "success",
          text: res.isSynthetic
            ? `Recommendation ${id} marked as "${decision}" in local synthetic demo mode (not persisted to backend).`
            : `Recommendation ${id} persisted as "${decision}".`,
        });
      } catch (err) {
        setActionMessage({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "Failed to record recommendation decision.",
        });
      } finally {
        setSubmittingId(null);
      }
    },
    [],
  );

  return {
    items: filteredItems,
    isSynthetic,
    loading,
    error,
    filters,
    setFilters,
    refresh,
    submittingId,
    actionMessage,
    recordDecision,
  };
}
