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
  medium: "#38BDF8",
  high: "#F59E0B",
  critical: "#EF4444",
};

export function ReportsCharts({ report }: { report: ReportSummaryData }) {
  const mounted = useIsClient();

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle>Transaction Analysis</CardTitle>
          <CardDescription>
            Flagged events vs. cleared false-positive signals
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.transactionAnalysis}>
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="period" stroke="#64748B" fontSize={12} />
                  <YAxis stroke="#64748B" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111B2E",
                      borderColor: "#26354B",
                      borderRadius: "0.75rem",
                      color: "#F1F5F9",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="flagged"
                    name="Flagged Signals"
                    fill="#F59E0B"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="falsePositiveCleared"
                    name="Cleared"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-lg bg-rp-sidebar/60" />
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Suspicious Activity Trends</CardTitle>
          <CardDescription>
            Category breakdown of behavioural & device anomalies
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={report.suspiciousTrends}>
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="period" stroke="#64748B" fontSize={12} />
                  <YAxis stroke="#64748B" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111B2E",
                      borderColor: "#26354B",
                      borderRadius: "0.75rem",
                      color: "#F1F5F9",
                      fontSize: "12px",
                    }}
                  />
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
                    name="Velocity"
                    stroke="#8B5CF6"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="deviceMismatches"
                    name="Device Mismatch"
                    stroke="#F59E0B"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-lg bg-rp-sidebar/60" />
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Risk Distribution</CardTitle>
          <CardDescription>
            Customer portfolio share across RiskPulse tiers
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.riskDistribution}>
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748B"
                    fontSize={11}
                    tickFormatter={(v: string) => v.replace(" Risk", "")}
                  />
                  <YAxis stroke="#64748B" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111B2E",
                      borderColor: "#26354B",
                      borderRadius: "0.75rem",
                      color: "#F1F5F9",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Customers" radius={[4, 4, 0, 0]}>
                    {report.riskDistribution.map((entry) => (
                      <Cell key={entry.level} fill={RISK_COLORS[entry.level]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-lg bg-rp-sidebar/60" />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
