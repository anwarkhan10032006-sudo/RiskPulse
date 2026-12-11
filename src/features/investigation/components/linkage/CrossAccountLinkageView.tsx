"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Info, Link2, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fetchCrossAccountLinkage } from "../../services/investigationApi";
import type {
  CrossAccountLink,
  RelationshipStrength,
  SharedAttributeType,
} from "../../types";

interface CrossAccountLinkageViewProps {
  initialCustomerId?: string;
  onOpenNetwork?: (customerId: string) => void;
}

const STRENGTH_BADGE: Record<
  RelationshipStrength,
  { label: string; variant: "critical" | "warning" | "neutral" }
> = {
  strong: { label: "Strong", variant: "critical" },
  moderate: { label: "Moderate", variant: "warning" },
  weak: { label: "Weak", variant: "neutral" },
};

export function CrossAccountLinkageView({
  initialCustomerId,
  onOpenNetwork,
}: CrossAccountLinkageViewProps) {
  const [accountQuery, setAccountQuery] = React.useState(
    initialCustomerId || "ACC-4401",
  );
  const [activeAccountId, setActiveAccountId] = React.useState(
    initialCustomerId || "ACC-4401",
  );
  const [strengthFilter, setStrengthFilter] = React.useState<
    RelationshipStrength | "all"
  >("all");
  const [attributeFilter, setAttributeFilter] = React.useState<
    SharedAttributeType | "all"
  >("all");

  const [links, setLinks] = React.useState<CrossAccountLink[]>([]);
  const [isSynthetic, setIsSynthetic] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    void fetchCrossAccountLinkage(activeAccountId)
      .then((res) => {
        if (!active) return;
        setLinks(res.links);
        setIsSynthetic(res.isSynthetic);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load cross-account relationships.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeAccountId, refreshTick]);

  const filteredLinks = React.useMemo(() => {
    return links.filter((link) => {
      const strength =
        link.strength ??
        (link.confidence >= 0.8
          ? "strong"
          : link.confidence >= 0.55
            ? "moderate"
            : "weak");
      if (strengthFilter !== "all" && strength !== strengthFilter) return false;
      if (
        attributeFilter !== "all" &&
        link.sharedAttributeType !== attributeFilter
      ) {
        return false;
      }
      return true;
    });
  }, [links, strengthFilter, attributeFilter]);

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = accountQuery.trim();
    if (!trimmed) return;
    setLoading(true);
    setActiveAccountId(trimmed);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isSynthetic ? <SyntheticDataBadge /> : null}
          <Badge variant="info" className="gap-1.5">
            <Link2 className="h-3 w-3" />
            <span>Subject: {activeAccountId}</span>
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          {onOpenNetwork ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenNetwork(activeAccountId)}
            >
              Inspect in Network Graph
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setLoading(true);
              setRefreshTick((t) => t + 1);
            }}
            disabled={loading}
          >
            <RefreshCw
              className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"}
            />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
        <span>
          Shared devices, IPs, or beneficiaries are{" "}
          <strong className="text-rp-text">investigative leads only</strong> and
          never standalone proof of fraud (e.g., household or corporate networks
          commonly share identifiers).
        </span>
      </div>

      <Card>
        <CardContent className="pt-5">
          <form
            onSubmit={handleAnalyze}
            className="grid gap-3 md:grid-cols-4"
          >
            <div className="flex gap-2 md:col-span-2">
              <Input
                value={accountQuery}
                onChange={(e) => setAccountQuery(e.target.value)}
                placeholder="Customer or Account ID..."
                aria-label="Account or Customer ID for linkage"
              />
              <Button type="submit" size="sm" disabled={loading}>
                Analyze
              </Button>
            </div>

            <select
              aria-label="Filter by relationship strength"
              value={strengthFilter}
              onChange={(e) =>
                setStrengthFilter(
                  e.target.value as RelationshipStrength | "all",
                )
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              <option value="all">All Strengths</option>
              <option value="strong">Strong (&ge; 80%)</option>
              <option value="moderate">Moderate (55–79%)</option>
              <option value="weak">Weak (&lt; 55%)</option>
            </select>

            <select
              aria-label="Filter by shared attribute"
              value={attributeFilter}
              onChange={(e) =>
                setAttributeFilter(
                  e.target.value as SharedAttributeType | "all",
                )
              }
              className="h-9 rounded-md border border-rp-border bg-rp-sidebar px-3 text-sm text-rp-text focus:outline-none focus:ring-1 focus:ring-rp-primary"
            >
              <option value="all">All Shared Signals</option>
              <option value="device">Device Fingerprint</option>
              <option value="ip">IP / Network</option>
              <option value="beneficiary">Beneficiary</option>
              <option value="phone">Phone</option>
              <option value="funding_source">Funding Source</option>
            </select>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState
          title="Analyzing cross-account relationships..."
          description="Evaluating shared devices, IPs, and beneficiary links."
        />
      ) : error ? (
        <ErrorState
          title="Unable to load cross-account linkage"
          message={error}
          onRetry={() => {
            setLoading(true);
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : filteredLinks.length === 0 ? (
        <EmptyState
          title="No linked accounts found"
          description="No cross-account relationships matched the current filters."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Source</TableHead>
                <TableHead>Linked Account</TableHead>
                <TableHead>Shared Signal</TableHead>
                <TableHead>Strength</TableHead>
                <TableHead>Confidence</TableHead>
                <TableHead>Risk</TableHead>
                <TableHead>Detected</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLinks.map((link) => {
                const strength =
                  link.strength ??
                  (link.confidence >= 0.8
                    ? "strong"
                    : link.confidence >= 0.55
                      ? "moderate"
                      : "weak");
                const strengthMeta = STRENGTH_BADGE[strength];
                return (
                  <TableRow key={link.id}>
                    <TableCell className="font-mono text-xs text-rp-text">
                      {link.sourceAccountId}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-medium text-rp-text">
                        {link.targetCustomerName}
                      </div>
                      <div className="font-mono text-[11px] text-rp-text-secondary">
                        {link.targetAccountId}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="neutral" className="uppercase">
                        {link.sharedAttributeType.replace("_", " ")}
                      </Badge>
                      <div className="mt-1 font-mono text-[11px] text-rp-text-secondary">
                        {link.attributeValueMasked}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={strengthMeta.variant}>
                        {strengthMeta.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-rp-text">
                      {Math.round(link.confidence * 100)}%
                    </TableCell>
                    <TableCell>
                      <RiskBadge level={link.riskLevel} />
                    </TableCell>
                    <TableCell className="text-xs text-rp-text-secondary">
                      {new Date(link.detectedAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="ghost" size="sm">
                        <Link
                          href={`/customers/${encodeURIComponent(link.targetAccountId)}`}
                        >
                          <span>Customer</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
