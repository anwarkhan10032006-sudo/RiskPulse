"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useIsClient } from "@/hooks/useIsClient";
import type { ReportSummaryData, RiskLevel } from "@/types/risk";

const RISK_COLORS: Record<RiskLevel, string> = {
  low: "#10B981",
  medium: "#6366F1",
  high: "#F59E0B",
  critical: "#EF4444",
};

const LIGHT_TOOLTIP = {
  backgroundColor: "#FFFFFF",
  borderColor: "#E2E8F0",
  borderRadius: "0.75rem",
  color: "#0F172A",
  fontSize: "12px",
  boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
};

export function ReportsCharts({ report }: { report: ReportSummaryData }) {
  const mounted = useIsClient();

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle>Transaction Outcomes</CardTitle>
          <CardDescription>Flagged vs cleared events</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.transactionAnalysis}>
                  <CartesianGrid
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis dataKey="period" stroke="#64748B" fontSize={12} />
                  <YAxis
                    stroke="#64748B"
                    fontSize={12}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={LIGHT_TOOLTIP} />
                  <Bar
                    dataKey="flagged"
                    name="Flagged"
                    fill="#F59E0B"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="falsePositiveCleared"
                    name="Cleared"
                    fill="#10B981"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" />
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Activity Trends</CardTitle>
          <CardDescription>Unusual patterns by category</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={report.suspiciousTrends}>
                  <CartesianGrid
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis dataKey="period" stroke="#64748B" fontSize={12} />
                  <YAxis
                    stroke="#64748B"
                    fontSize={12}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={LIGHT_TOOLTIP} />
                  <Line
                    type="monotone"
                    dataKey="accountTakeoverSignals"
                    name="Account Takeover"
                    stroke="#EF4444"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="velocityAnomalies"
                    name="Rapid Activity"
                    stroke="#6366F1"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="deviceMismatches"
                    name="New Device"
                    stroke="#F59E0B"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" />
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Risk Levels</CardTitle>
          <CardDescription>Accounts by risk tier</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.riskDistribution}>
                  <CartesianGrid
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    stroke="#64748B"
                    fontSize={11}
                    tickFormatter={(v: string) => v.replace(" Risk", "")}
                  />
                  <YAxis
                    stroke="#64748B"
                    fontSize={12}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={LIGHT_TOOLTIP} />
                  <Bar dataKey="count" name="Customers" radius={[6, 6, 0, 0]}>
                    {report.riskDistribution.map((entry) => (
                      <Cell key={entry.level} fill={RISK_COLORS[entry.level]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
