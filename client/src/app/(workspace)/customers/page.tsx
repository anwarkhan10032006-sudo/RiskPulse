"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpDown,
  ExternalLink,
  Eye,
  Fingerprint,
  Loader2,
  Network,
  Plus,
  Search,
  Upload,
} from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useAuth } from "@/features/auth";
import { apiClient } from "@/lib/apiClient";
import { fetchCustomers } from "@/services/api/riskpulse";
import type { AccountStatus, CustomerSummary, RiskLevel } from "@/types/risk";

type SortField = "riskScore" | "name" | "registeredAt" | "lastActivityAt";

function CustomersContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("search") ?? "";
  const { user, appPrefs } = useAuth();

  const [customers, setCustomers] = React.useState<CustomerSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [newCustomer, setNewCustomer] = React.useState({
    fullName: "",
    email: "",
    phone: "",
    city: "Bengaluru",
    country: "India",
    averageTransactionAmount: "5000",
  });
  const [newReferenceFace, setNewReferenceFace] = React.useState<string | null>(
    null,
  );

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
        if (!active) return;
        setCustomers(result.items);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load customer records.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleNewFaceFileChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    setCreateError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setCreateError("Reference photo must be JPEG, PNG, or WebP.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setCreateError("Reference photo must be 2 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setNewReferenceFace(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleCreateCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    if (!newCustomer.fullName.trim() || !newCustomer.email.trim() || !newCustomer.phone.trim()) {
      setCreateError("Please fill in name, email, and phone.");
      return;
    }
    setCreating(true);
    try {
      const externalId = `CUST-${Date.now().toString().slice(-6)}`;
      const createdRes = await apiClient.post<{ customer: { id: string } }>(
        "/customers",
        {
          externalId,
          fullName: newCustomer.fullName.trim(),
          email: newCustomer.email.trim(),
          phone: newCustomer.phone.trim(),
          kycStatus: "PENDING",
          profile: {
            city: newCustomer.city.trim() || "Bengaluru",
            country: newCustomer.country.trim() || "India",
            averageTransactionAmount:
              Number(newCustomer.averageTransactionAmount) || 5000,
            expectedMonthlyVolume:
              (Number(newCustomer.averageTransactionAmount) || 5000) * 10,
            preferredCurrency: "INR",
          },
        },
      );

      if (newReferenceFace && createdRes.data.customer?.id && canInvestigate) {
        try {
          await apiClient.post(
            `/customers/${encodeURIComponent(createdRes.data.customer.id)}/reference-face`,
            { imageDataUrl: newReferenceFace },
            { timeoutMs: 60000 },
          );
        } catch {
          // Customer record is created; investigator can retry reference enrollment from Customer Intelligence
        }
      }

      setCreateOpen(false);
      setNewCustomer({
        fullName: "",
        email: "",
        phone: "",
        city: "Bengaluru",
        country: "India",
        averageTransactionAmount: "5000",
      });
      setNewReferenceFace(null);
      await loadCustomers();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Unable to add customer.");
    } finally {
      setCreating(false);
    }
  }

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
        title="Customers"
        description="Browse monitored accounts, risk status, and recent activity."
        actions={
          <div className="flex items-center gap-2.5">
            <Badge variant="neutral">
              {filteredCustomers.length} of {customers.length}
            </Badge>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              <span>Add Customer</span>
            </Button>
          </div>
        }
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Customer</DialogTitle>
            <DialogDescription>
              Create a new customer profile for live monitoring.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCustomer} className="space-y-3.5">
            {createError ? (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {createError}
              </p>
            ) : null}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Full Name</label>
              <Input
                value={newCustomer.fullName}
                onChange={(e) => setNewCustomer((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="Priya Nair"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Email</label>
                <Input
                  type="email"
                  value={newCustomer.email}
                  onChange={(e) => setNewCustomer((p) => ({ ...p, email: e.target.value }))}
                  placeholder="priya@example.com"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Phone</label>
                <Input
                  value={newCustomer.phone}
                  onChange={(e) => setNewCustomer((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+919876543210"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">City</label>
                <Input
                  value={newCustomer.city}
                  onChange={(e) => setNewCustomer((p) => ({ ...p, city: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Country</label>
                <Input
                  value={newCustomer.country}
                  onChange={(e) => setNewCustomer((p) => ({ ...p, country: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Avg Transfer (INR)</label>
                <Input
                  type="number"
                  value={newCustomer.averageTransactionAmount}
                  onChange={(e) =>
                    setNewCustomer((p) => ({ ...p, averageTransactionAmount: e.target.value }))
                  }
                />
              </div>
            </div>
            {canInvestigate ? (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-rp-text">
                  Reference Face Photo (Optional)
                </label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rp-border bg-rp-bg px-3 py-1.5 text-xs font-medium text-rp-text hover:opacity-85">
                    <Upload className="h-3.5 w-3.5 text-rp-primary" />
                    <span>{newReferenceFace ? "Change Photo" : "Upload Photo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => void handleNewFaceFileChange(e)}
                    />
                  </label>
                  {newReferenceFace ? (
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={newReferenceFace}
                        alt="Reference preview"
                        className="h-9 w-9 rounded-md border border-rp-border object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setNewReferenceFace(null)}
                        className="text-xs text-rp-text-secondary underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-rp-text-secondary">
                      JPEG, PNG, or WebP up to 2 MB
                    </span>
                  )}
                </div>
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>Save Customer</span>
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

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
