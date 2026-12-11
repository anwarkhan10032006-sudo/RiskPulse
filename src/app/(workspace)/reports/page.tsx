"use client";

import * as React from "react";
import Link from "next/link";
import { Download, FileSpreadsheet } from "lucide-react";
import { ReportsCharts } from "@/components/reports/ReportsCharts";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/contexts/AuthContext";
import { fetchReportsSummary } from "@/services/api/riskpulse";
import type { ReportDateRange, ReportSummaryData, RiskLevel } from "@/types/risk";

const DATE_RANGES: Array<{ value: ReportDateRange; label: string }> = [
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
];

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const { appPrefs } = useAuth();
  const [dateRange, setDateRange] = React.useState<ReportDateRange>("7d");
  const [riskFilter, setRiskFilter] = React.useState<RiskLevel | "all">("all");
  const [report, setReport] = React.useState<ReportSummaryData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadReport = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchReportsSummary(dateRange);
      setReport(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load analytics report.",
      );
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  React.useEffect(() => {
    let active = true;
    void fetchReportsSummary(dateRange)
      .then((result) => {
        if (active) {
          setReport(result);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load analytics report.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dateRange]);

  const filteredRows = React.useMemo(() => {
    if (!report) return [];
    if (riskFilter === "all") return report.customerRiskRows;
    return report.customerRiskRows.filter((row) => row.riskLevel === riskFilter);
  }, [report, riskFilter]);

  function handleExportCsv() {
    if (!report) return;
    const header = [
      "Customer ID",
      "Customer Name",
      "Risk Score",
      "Risk Level",
      "Flagged Events",
      "Account Status",
      "Top Risk Signal",
      "Data Origin",
    ].join(",");

    const lines = filteredRows.map((row) =>
      [
        row.customerId,
        `"${row.customerName.replace(/"/g, '""')}"`,
        row.riskScore,
        row.riskLevel,
        row.flaggedEvents,
        row.accountStatus,
        `"${row.topSignal.replace(/"/g, '""')}"`,
        report.isSynthetic ? "SYNTHETIC_DEMO" : "LIVE_BACKEND",
      ].join(","),
    );

    triggerDownload(
      `riskpulse-report-${report.dateRange}.csv`,
      [header, ...lines].join("\n"),
      "text/csv;charset=utf-8",
    );
  }

  function handleExportJson() {
    if (!report) return;
    triggerDownload(
      `riskpulse-report-${report.dateRange}.json`,
      JSON.stringify(
        {
          ...report,
          filteredCustomerRiskRows: filteredRows,
        },
        null,
        2,
      ),
      "application/json;charset=utf-8",
    );
  }

  if (loading && !report) {
    return <LoadingState title="Generating analytics report..." />;
  }

  if (error && !report) {
    return <ErrorState message={error} onRetry={() => void loadReport()} />;
  }

  if (!report) {
    return null;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Fraud detection summaries, transaction risk analysis, and exportable customer risk reports."
        badge={
          report.isSynthetic && appPrefs.showSyntheticBadges ? (
            <SyntheticDataBadge />
          ) : null
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </Button>
            <Button size="sm" onClick={handleExportJson}>
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            {DATE_RANGES.map((item) => (
              <Button
                key={item.value}
                size="sm"
                variant={dateRange === item.value ? "default" : "outline"}
                onClick={() => setDateRange(item.value)}
              >
                {item.label}
              </Button>
            ))}
          </div>

          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as RiskLevel | "all")}
            aria-label="Filter report table by risk level"
            className="h-8 rounded-lg border border-rp-border bg-rp-bg px-3 text-xs text-rp-text"
          >
            <option value="all">All Risk Tiers</option>
            <option value="critical">Critical Risk</option>
            <option value="high">High Risk</option>
            <option value="medium">Medium Risk</option>
            <option value="low">Low Risk</option>
          </select>
        </CardContent>
      </Card>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-rp-text-secondary">Evaluated Transactions</p>
            <p className="mt-1 text-2xl font-semibold text-rp-text">
              {report.summary.totalEvaluatedTransactions.toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-rp-text-secondary">Flagged Signals</p>
            <p className="mt-1 text-2xl font-semibold text-rp-warning">
              {report.summary.flaggedEvents.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-rp-text-muted">
              {report.summary.flaggedRatePercent}% flag rate
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-rp-text-secondary">Elevated-Risk Customers</p>
            <p className="mt-1 text-2xl font-semibold text-rp-critical">
              {report.summary.highRiskCustomers.toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-rp-text-secondary">Open Investigations</p>
            <p className="mt-1 text-2xl font-semibold text-rp-primary">
              {report.summary.openInvestigations.toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </section>

      <ReportsCharts report={report} />

      <Card>
        <CardHeader>
          <CardTitle>Customer Risk Report</CardTitle>
          <CardDescription>
            Auditable summary of customer risk scores and primary supporting signals
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Risk Indicator</TableHead>
                <TableHead>Account Status</TableHead>
                <TableHead>Flagged Events</TableHead>
                <TableHead>Top Signal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.map((row) => (
                <TableRow key={row.customerId}>
                  <TableCell>
                    <Link
                      href={`/customers/${row.customerId}`}
                      className="font-medium text-rp-text hover:text-rp-primary"
                    >
                      {row.customerName}
                    </Link>
                    <p className="font-mono text-xs text-rp-text-muted">
                      {row.customerId}
                    </p>
                  </TableCell>
                  <TableCell>
                    <RiskBadge level={row.riskLevel} score={row.riskScore} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={row.accountStatus} />
                  </TableCell>
                  <TableCell className="text-sm font-medium">
                    {row.flaggedEvents}
                  </TableCell>
                  <TableCell className="text-xs text-rp-text-secondary">
                    {row.topSignal}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
