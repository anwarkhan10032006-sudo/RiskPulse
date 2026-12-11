"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpDown,
  ExternalLink,
  Eye,
  Fingerprint,
  Network,
  Search,
} from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/contexts/AuthContext";
import { fetchCustomers } from "@/services/api/riskpulse";
import type { AccountStatus, CustomerSummary, RiskLevel } from "@/types/risk";

type SortField = "riskScore" | "name" | "registeredAt" | "lastActivityAt";

function CustomersContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("search") ?? "";
  const { user, appPrefs } = useAuth();

  const [customers, setCustomers] = React.useState<CustomerSummary[]>([]);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [searchOverride, setSearchOverride] = React.useState<{
    base: string;
    value: string;
  } | null>(null);
  const search =
    searchOverride && searchOverride.base === initialQuery
      ? searchOverride.value
      : initialQuery;
  const setSearch = React.useCallback(
    (value: string) => setSearchOverride({ base: initialQuery, value }),
    [initialQuery],
  );
  const [riskFilter, setRiskFilter] = React.useState<RiskLevel | "all">("all");
  const [statusFilter, setStatusFilter] = React.useState<AccountStatus | "all">("all");
  const [sortBy, setSortBy] = React.useState<SortField>("riskScore");
  const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("desc");
  const [selectedCustomer, setSelectedCustomer] =
    React.useState<CustomerSummary | null>(null);

  const loadCustomers = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchCustomers();
      setCustomers(result.items);
      setIsSynthetic(result.isSynthetic);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load customer records.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void fetchCustomers()
      .then((result) => {
        if (active) {
          setCustomers(result.items);
          setIsSynthetic(result.isSynthetic);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load customer records.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredCustomers = React.useMemo(() => {
    const query = search.trim().toLowerCase();

    return customers
      .filter((customer) => {
        if (riskFilter !== "all" && customer.riskLevel !== riskFilter) return false;
        if (statusFilter !== "all" && customer.accountStatus !== statusFilter)
          return false;
        if (!query) return true;
        return (
          customer.id.toLowerCase().includes(query) ||
          customer.name.toLowerCase().includes(query) ||
          customer.deviceSummary.toLowerCase().includes(query) ||
          (customer.recentActivitySummary ?? "").toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === "riskScore") {
          comparison = a.riskScore - b.riskScore;
        } else if (sortBy === "name") {
          comparison = a.name.localeCompare(b.name);
        } else if (sortBy === "registeredAt") {
          comparison = a.registeredAt.localeCompare(b.registeredAt);
        } else {
          comparison = a.lastActivityAt.localeCompare(b.lastActivityAt);
        }
        return sortOrder === "asc" ? comparison : -comparison;
      });
  }, [customers, search, riskFilter, statusFilter, sortBy, sortOrder]);

  function toggleSort(field: SortField) {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder(field === "name" ? "asc" : "desc");
    }
  }

  if (loading) {
    return <LoadingState title="Loading monitored customers..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadCustomers()} />;
  }

  const canInvestigate = user.role === "Admin" || user.role === "Investigator";
  const compact = appPrefs.tableDensity === "compact";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Overview"
        description="Searchable directory of monitored customers, risk indicators, and device telemetry."
        badge={
          isSynthetic && appPrefs.showSyntheticBadges ? (
            <SyntheticDataBadge />
          ) : null
        }
        actions={
          <Badge variant="neutral">
            {filteredCustomers.length} of {customers.length} customers
          </Badge>
        }
      />

      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-rp-text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by Customer ID, name, device, or activity..."
              aria-label="Search customers"
              className="pl-9"
            />
          </div>

          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as RiskLevel | "all")}
            aria-label="Filter by risk level"
            className="h-9 rounded-lg border border-rp-border bg-rp-bg px-3 text-sm text-rp-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-primary/50"
          >
            <option value="all">All Risk Levels</option>
            <option value="critical">Critical Risk</option>
            <option value="high">High Risk</option>
            <option value="medium">Medium Risk</option>
            <option value="low">Low Risk</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as AccountStatus | "all")
            }
            aria-label="Filter by account status"
            className="h-9 rounded-lg border border-rp-border bg-rp-bg px-3 text-sm text-rp-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-primary/50"
          >
            <option value="all">All Account Statuses</option>
            <option value="active">Active</option>
            <option value="under_review">Under Review</option>
            <option value="restricted">Restricted</option>
            <option value="suspended">Suspended</option>
          </select>
        </CardContent>
      </Card>

      {filteredCustomers.length === 0 ? (
        <EmptyState
          title="No matching customers"
          description="Adjust your search query or clear the risk/status filters."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setRiskFilter("all");
                setStatusFilter("all");
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => toggleSort("registeredAt")}
                    className="inline-flex items-center gap-1 hover:text-rp-text"
                  >
                    <span>Registered</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => toggleSort("riskScore")}
                    className="inline-flex items-center gap-1 hover:text-rp-text"
                  >
                    <span>Risk Indicator</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
                <TableHead>Device Information</TableHead>
                <TableHead>Recent Activity</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCustomers.map((customer) => (
                <TableRow key={customer.id}>
                  <TableCell className={compact ? "py-2" : undefined}>
                    <div className="space-y-0.5">
                      <Link
                        href={`/customers/${customer.id}`}
                        className="font-medium text-rp-text hover:text-rp-primary"
                      >
                        {customer.name}
                      </Link>
                      <p className="font-mono text-xs text-rp-text-muted">
                        {customer.id}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className={compact ? "py-2 text-xs text-rp-text-secondary" : "text-xs text-rp-text-secondary"}>
                    {customer.registeredAt}
                  </TableCell>
                  <TableCell className={compact ? "py-2" : undefined}>
                    <StatusBadge status={customer.accountStatus} />
                  </TableCell>
                  <TableCell className={compact ? "py-2" : undefined}>
                    <RiskBadge level={customer.riskLevel} score={customer.riskScore} />
                  </TableCell>
                  <TableCell className="max-w-[220px] truncate text-xs text-rp-text-secondary">
                    {customer.deviceSummary}
                  </TableCell>
                  <TableCell className="max-w-[240px] truncate text-xs text-rp-text-secondary">
                    {customer.recentActivitySummary ?? "No recent anomalies"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedCustomer(customer)}
                        aria-label={`Preview ${customer.name}`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Quick View</span>
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/customers/${customer.id}`}>
                          <span>Detail</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Sheet
        open={Boolean(selectedCustomer)}
        onOpenChange={(open) => {
          if (!open) setSelectedCustomer(null);
        }}
      >
        <SheetContent side="right" className="overflow-y-auto">
          {selectedCustomer ? (
            <div className="space-y-5">
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-rp-primary">
                    {selectedCustomer.id}
                  </span>
                  <RiskBadge
                    level={selectedCustomer.riskLevel}
                    score={selectedCustomer.riskScore}
                  />
                </div>
                <SheetTitle>{selectedCustomer.name}</SheetTitle>
                <p className="text-xs text-rp-text-secondary">
                  {selectedCustomer.deviceSummary}
                </p>
              </SheetHeader>

              <div className="space-y-2 rounded-lg border border-rp-border bg-rp-card p-3.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-rp-text-muted">Account Status</span>
                  <StatusBadge status={selectedCustomer.accountStatus} />
                </div>
                <div className="flex justify-between">
                  <span className="text-rp-text-muted">Registered</span>
                  <span className="text-rp-text">{selectedCustomer.registeredAt}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-rp-text-muted">Last Activity</span>
                  <span className="text-rp-text">
                    {new Date(selectedCustomer.lastActivityAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-rp-text-muted">
                  Supporting Risk Indicators
                </p>
                {(selectedCustomer.indicators ?? []).map((ind) => (
                  <div
                    key={ind.id}
                    className="rounded-lg border border-rp-border bg-rp-card p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-rp-text">{ind.label}</span>
                      <RiskBadge level={ind.severity} />
                    </div>
                    <p className="mt-1 text-rp-text-secondary">{ind.description}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <Button asChild size="sm">
                  <Link href={`/customers/${selectedCustomer.id}`}>
                    Open Full Customer Profile
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link
                    href={`/customer-intelligence?customerId=${encodeURIComponent(selectedCustomer.id)}`}
                  >
                    <Fingerprint className="h-3.5 w-3.5" />
                    <span>Open Customer Intelligence (P3)</span>
                  </Link>
                </Button>
                {canInvestigate ? (
                  <Button asChild variant="secondary" size="sm">
                    <Link
                      href={`/fraud-intelligence?customerId=${encodeURIComponent(selectedCustomer.id)}`}
                    >
                      <Network className="h-3.5 w-3.5" />
                      <span>Open Fraud Investigation (P4)</span>
                    </Link>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default function CustomersPage() {
  return (
    <React.Suspense fallback={<LoadingState title="Loading customers..." />}>
      <CustomersContent />
    </React.Suspense>
  );
}
