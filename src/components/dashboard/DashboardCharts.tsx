"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import type {
  RiskDistributionPoint,
  RiskLevel,
  TransactionTrendPoint,
} from "@/types/risk";

const RISK_COLORS: Record<RiskLevel, string> = {
  low: "#10B981",
  medium: "#38BDF8",
  high: "#F59E0B",
  critical: "#EF4444",
};

interface DashboardChartsProps {
  transactionTrends: TransactionTrendPoint[];
  riskDistribution: RiskDistributionPoint[];
}

export function DashboardCharts({
  transactionTrends,
  riskDistribution,
}: DashboardChartsProps) {
  const mounted = useIsClient();

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader>
          <CardTitle>Transaction Activity & Flagged Signals</CardTitle>
          <CardDescription>
            Daily monitored transaction volume compared against flagged risk events
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={transactionTrends}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#64748B"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    stroke="#64748B"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    stroke="#F59E0B"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111B2E",
                      borderColor: "#26354B",
                      borderRadius: "0.75rem",
                      color: "#F1F5F9",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="totalTransactions"
                    name="Monitored Txns"
                    stroke="#8B5CF6"
                    strokeWidth={2}
                    fill="#8B5CF6"
                    fillOpacity={0.14}
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="flaggedTransactions"
                    name="Flagged Signals"
                    stroke="#F59E0B"
                    strokeWidth={2}
                    fill="#F59E0B"
                    fillOpacity={0.12}
                  />
                </AreaChart>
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
            Monitored customer segmentation by current indicator tier
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-52 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={riskDistribution}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <CartesianGrid stroke="#26354B" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748B"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val: string) => val.replace(" Risk", "")}
                  />
                  <YAxis
                    stroke="#64748B"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111B2E",
                      borderColor: "#26354B",
                      borderRadius: "0.75rem",
                      color: "#F1F5F9",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Customers" radius={[6, 6, 0, 0]}>
                    {riskDistribution.map((entry) => (
                      <Cell key={entry.level} fill={RISK_COLORS[entry.level]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-lg bg-rp-sidebar/60" />
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            {riskDistribution.map((tier) => (
              <div
                key={tier.level}
                className="flex items-center justify-between rounded-lg border border-rp-border bg-rp-sidebar/60 px-2.5 py-1.5"
              >
                <span className="flex items-center gap-1.5 text-rp-text-secondary">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: RISK_COLORS[tier.level] }}
                  />
                  <span>{tier.label.replace(" Risk", "")}</span>
                </span>
                <span className="font-medium text-rp-text">{tier.percentage}%</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
