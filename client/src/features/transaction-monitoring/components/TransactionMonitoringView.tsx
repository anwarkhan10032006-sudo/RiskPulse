"use client";

import * as React from "react";
import { Radio, RefreshCw, Search, X } from "lucide-react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { RiskLevel } from "@/types/risk";
import { useTransactions } from "../hooks/useTransactions";
import type {
  MonitoredTransaction,
  TransactionChannel,
  TransactionStatus,
} from "../types";
import { TransactionDetailSheet } from "./TransactionDetailSheet";
import { TransactionStatusBadge } from "./TransactionStatusBadge";

interface TransactionMonitoringViewProps {
  initialCustomerId?: string;
  onOpenCase?: (caseId: string) => void;
}

const STATUS_FILTERS: Array<{ value: TransactionStatus | "all"; label: string }> = [
  { value: "all", label: "All Statuses" },
  { value: "held", label: "Held" },
  { value: "pending", label: "Pending" },
  { value: "failed", label: "Failed" },
  { value: "completed", label: "Completed" },
];

const RISK_FILTERS: Array<{ value: RiskLevel | "all"; label: string }> = [
  { value: "all", label: "All Risk Levels" },
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

const CHANNEL_FILTERS: Array<{ value: TransactionChannel | "all"; label: string }> = [
  { value: "all", label: "All Channels" },
  { value: "wire", label: "Wire" },
  { value: "upi_instant", label: "UPI / Instant" },
  { value: "card", label: "Card" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "wallet", label: "Wallet" },
];

function formatAmount(amount: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function TransactionMonitoringView({
  initialCustomerId,
  onOpenCase,
}: TransactionMonitoringViewProps) {
  const {
    items,
    isSynthetic,
    loading,
    error,
    filters,
    setFilters,
    refresh,
    streamStatus,
  } = useTransactions({ initialCustomerId });

  const [selectedTx, setSelectedTx] = React.useState<MonitoredTransaction | null>(
    null,
  );

  const statusCounts = React.useMemo(() => {
    return items.reduce<Record<TransactionStatus, number>>(
      (acc, tx) => {
        acc[tx.status] += 1;
        return acc;
      },
      { held: 0, pending: 0, failed: 0, completed: 0 },
    );
  }, [items]);

  const resetFilters = () => {
    setFilters({
      status: "all",
      riskLevel: "all",
      channel: "all",
      customerId: undefined,
      search: "",
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isSynthetic ? <SyntheticDataBadge /> : null}
          <Badge variant="neutral" className="gap-1.5">
            <Radio className="h-3 w-3 text-rp-primary" />
            <span>{streamStatus.label}</span>
          </Badge>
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
          onClick={() => void refresh()}
          disabled={loading}
        >
          <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
          <span>Refresh</span>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            { key: "held", title: "Held for Review", note: "Awaiting investigator decision" },
            { key: "pending", title: "Pending", note: "In verification / settlement" },
            { key: "failed", title: "Failed", note: "Rejected or timed out" },
            { key: "completed", title: "Completed", note: "Settled normally" },
          ] as const
        ).map((card) => {
          const active = filters.status === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  status: prev.status === card.key ? "all" : card.key,
                }))
              }
              className="text-left"
            >
              <Card
                className={
                  active
                    ? "border-rp-primary/60 transition-colors"
                    : "transition-colors hover:border-rp-primary/30"
                }
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-medium text-rp-text-secondary">
                    {card.title}
                  </CardTitle>
                  <TransactionStatusBadge status={card.key} />
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-semibold text-rp-text">
                    {statusCounts[card.key]}
                  </p>
                  <p className="mt-0.5 text-[11px] text-rp-text-secondary">
                    {card.note}
                  </p>
                </CardContent>
              </Card>
            </button>
          );
        })}
      </div>

      <Card>
        <CardContent className="pt-5">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-rp-text-secondary" />
              <Input
                value={filters.search ?? ""}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, search: e.target.value }))
                }
                placeholder="Search ID, customer, counterparty..."
                className="pl-9"
                aria-label="Search monitored transactions"
              />
            </div>

            <select
              aria-label="Filter by transaction status"
              value={filters.status ?? "all"}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  status: e.target.value as TransactionStatus | "all",
                }))
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              {STATUS_FILTERS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by risk level"
              value={filters.riskLevel ?? "all"}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  riskLevel: e.target.value as RiskLevel | "all",
                }))
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              {RISK_FILTERS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by channel"
              value={filters.channel ?? "all"}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  channel: e.target.value as TransactionChannel | "all",
                }))
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              {CHANNEL_FILTERS.map((opt) => (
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
          title="Loading monitored transactions..."
          description="Fetching transaction feed and explainable risk signals."
        />
      ) : error ? (
        <ErrorState
          title="Unable to load transactions"
          message={error}
          onRetry={() => void refresh()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching transactions"
          description="Adjust your search or status/risk filters to inspect other transactions."
          action={
            <Button variant="outline" size="sm" onClick={resetFilters}>
              Reset Filters
            </Button>
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Transaction</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Counterparty</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Risk Indicator</TableHead>
                <TableHead>Evidence Summary</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((tx) => (
                <TableRow
                  key={tx.id}
                  className="cursor-pointer"
                  onClick={() => setSelectedTx(tx)}
                >
                  <TableCell>
                    <div
                      className="max-w-[140px] truncate font-mono text-xs font-semibold text-rp-text"
                      title={tx.id}
                    >
                      {tx.id}
                    </div>
                    <div className="text-[11px] text-rp-text-secondary">
                      {new Date(tx.timestamp).toLocaleString()}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="max-w-[160px] truncate text-xs font-medium text-rp-text">
                      {tx.customerName}
                    </div>
                    <div
                      className="max-w-[140px] truncate font-mono text-[11px] text-rp-text-secondary"
                      title={tx.customerId}
                    >
                      {tx.customerId}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-xs text-rp-text">{tx.counterparty}</div>
                    <div className="text-[11px] uppercase text-rp-text-secondary">
                      {tx.channel.replace("_", " ")}
                    </div>
                  </TableCell>
                  <TableCell className="font-semibold text-rp-text">
                    {formatAmount(tx.amount, tx.currency)}
                  </TableCell>
                  <TableCell>
                    <TransactionStatusBadge status={tx.status} />
                  </TableCell>
                  <TableCell>
                    <RiskBadge level={tx.riskLevel} score={tx.riskScore} />
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <p className="truncate text-xs text-rp-text-secondary">
                      {tx.explanationSummary}
                    </p>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTx(tx);
                      }}
                    >
                      Inspect
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <TransactionDetailSheet
        transaction={selectedTx}
        open={Boolean(selectedTx)}
        onOpenChange={(open) => {
          if (!open) setSelectedTx(null);
        }}
        onOpenCase={onOpenCase}
      />
    </div>
  );
}
