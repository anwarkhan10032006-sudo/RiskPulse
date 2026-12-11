"use client";

import * as React from "react";
import {
  fetchMonitoredTransactions,
  getTransactionStreamStatus,
} from "../services/transactionsApi";
import type {
  MonitoredTransaction,
  TransactionFilterParams,
} from "../types";

export interface UseTransactionsOptions {
  initialCustomerId?: string;
}

export function useTransactions(options: UseTransactionsOptions = {}) {
  const [filters, setFilters] = React.useState<TransactionFilterParams>({
    status: "all",
    riskLevel: "all",
    channel: "all",
    customerId: options.initialCustomerId || undefined,
    search: "",
  });

  const [items, setItems] = React.useState<MonitoredTransaction[]>([]);
  const [total, setTotal] = React.useState(0);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;

    void fetchMonitoredTransactions(filters)
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setTotal(result.total);
        setIsSynthetic(result.isSynthetic);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load monitored transactions.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters, refreshTick]);

  const refresh = React.useCallback(() => {
    setLoading(true);
    setRefreshTick((tick) => tick + 1);
  }, []);

  const streamStatus = React.useMemo(() => getTransactionStreamStatus(), []);

  return {
    items,
    total,
    isSynthetic,
    loading,
    error,
    filters,
    setFilters,
    refresh,
    streamStatus,
  };
}
