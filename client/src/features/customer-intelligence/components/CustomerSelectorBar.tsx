"use client";

import * as React from "react";
import { RefreshCw, Search, X } from "lucide-react";
import { formatAccountStatus } from "../services/customerIntelApi";
import type { CustomerListItem } from "../types";

interface CustomerSelectorBarProps {
  customers: CustomerListItem[];
  selectedCustomerId: string;
  searchQuery: string;
  loadingList: boolean;
  loadingDetail: boolean;
  onSearchChange: (value: string) => void;
  onSelectCustomer: (customerId: string) => void;
  onRefresh: () => void;
}

export function CustomerSelectorBar({
  customers,
  selectedCustomerId,
  searchQuery,
  loadingList,
  loadingDetail,
  onSearchChange,
  onSelectCustomer,
  onRefresh,
}: CustomerSelectorBarProps) {
  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.externalId.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q),
    );
  }, [customers, searchQuery]);

  return (
    <div
      className="rounded-xl border p-4"
      style={{
        backgroundColor: "var(--ci-card)",
        borderColor: "var(--ci-border)",
      }}
    >
      <div className="grid gap-3 md:grid-cols-12 md:items-end">
        <div className="space-y-1.5 md:col-span-5">
          <label
            htmlFor="ci-customer-search"
            className="text-xs font-medium"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Search customer
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--ci-text-secondary)" }}
            />
            <input
              id="ci-customer-search"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by Customer ID or name..."
              className="h-9 w-full rounded-lg border pl-9 pr-8 text-sm outline-none transition-colors focus:ring-2 focus:ring-[#D97736]/30"
              style={{
                backgroundColor: "var(--ci-bg)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 opacity-70 hover:opacity-100"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5 md:col-span-5">
          <label
            htmlFor="ci-customer-select"
            className="text-xs font-medium"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Select customer profile ({filtered.length})
          </label>
          <select
            id="ci-customer-select"
            value={selectedCustomerId}
            onChange={(e) => onSelectCustomer(e.target.value)}
            disabled={loadingList}
            className="h-9 w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:ring-2 focus:ring-[#D97736]/30"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <option value="">— Select a customer —</option>
            {filtered.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.externalId} · {customer.fullName} ({formatAccountStatus(customer)})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 md:col-span-2 md:justify-end">
          {selectedCustomerId ? (
            <button
              type="button"
              onClick={() => onSelectCustomer("")}
              className="inline-flex h-9 items-center justify-center rounded-lg border px-3 text-xs font-medium transition-colors hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-bg)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text-secondary)",
              }}
            >
              Clear
            </button>
          ) : null}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loadingList || loadingDetail}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors hover:opacity-80 disabled:opacity-50 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingList || loadingDetail ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>
    </div>
  );
}
