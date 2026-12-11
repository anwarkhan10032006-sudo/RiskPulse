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
import type {
  DetectionTrendPoint,
  RiskDistributionBucket,
  TriggeredPatternItem,
} from "../types";

interface DetectionPerformanceSectionProps {
  riskDistribution: RiskDistributionBucket[];
  topPatterns: TriggeredPatternItem[];
  trends: DetectionTrendPoint[];
  theme: "light" | "dark";
}

const RISK_BAR_COLORS: Record<RiskDistributionBucket["level"], string> = {
  Low: "#059669",
  Medium: "#D97736",
  High: "#DC2626",
};

export function DetectionPerformanceSection({
  riskDistribution,
  topPatterns,
  trends,
  theme,
}: DetectionPerformanceSectionProps) {
  const totalRiskCustomers = riskDistribution.reduce(
    (sum, item) => sum + item.count,
    0,
  );
  const totalTrendActivity = trends.reduce(
    (sum, point) => sum + point.totalActivity,
    0,
  );
  const maxPatternCount = Math.max(...topPatterns.map((p) => p.count), 1);

  const gridStroke = theme === "dark" ? "#38332F" : "#E8E5DF";
  const axisStroke = theme === "dark" ? "#AAA39C" : "#77716B";
  const tooltipStyle: React.CSSProperties = {
    backgroundColor: theme === "dark" ? "#242424" : "#FFFFFF",
    borderColor: theme === "dark" ? "#38332F" : "#E8E5DF",
    borderRadius: 10,
    color: theme === "dark" ? "#F5F3F0" : "#252525",
    fontSize: 12,
  };
  const accentColor = theme === "dark" ? "#E58A4B" : "#D97736";

  return (
    <section aria-label="Detection Performance" className="space-y-3">
      <div>
        <h2
          className="text-base font-semibold"
          style={{ color: "var(--ci-text)" }}
        >
          Detection Performance
        </h2>
        <p
          className="text-xs"
          style={{ color: "var(--ci-text-secondary)" }}
        >
          Customer risk breakdown, top triggered fraud patterns, and recent
          detection trends.
        </p>
      </div>

      {/* Top Row: Risk Distribution + Most Frequently Triggered Patterns */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Risk Distribution Chart */}
        <div
          className="rounded-xl border p-4"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <h3
            className="text-sm font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            Risk Distribution
          </h3>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Monitored customer accounts grouped by risk level.
          </p>

          {totalRiskCustomers === 0 ? (
            <EmptyChartState />
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={riskDistribution}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="level"
                    stroke={axisStroke}
                    fontSize={12}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    stroke={axisStroke}
                    fontSize={11}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    cursor={{
                      fill:
                        theme === "dark"
                          ? "rgba(255,255,255,0.04)"
                          : "rgba(0,0,0,0.03)",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Customers"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={56}
                  >
                    {riskDistribution.map((entry) => (
                      <Cell
                        key={entry.level}
                        fill={RISK_BAR_COLORS[entry.level]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* 2. Most Frequently Triggered Fraud Patterns */}
        <div
          className="rounded-xl border p-4"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <h3
            className="text-sm font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            Most Frequently Triggered Fraud Patterns
          </h3>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Suspicious behaviours observed most often across assessments.
          </p>

          {topPatterns.length === 0 ? (
            <EmptyChartState />
          ) : (
            <div className="mt-4 space-y-3">
              {topPatterns.map((pattern) => {
                const widthPct = Math.max(
                  10,
                  Math.round((pattern.count / maxPatternCount) * 100),
                );
                return (
                  <div key={pattern.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className="truncate font-medium"
                        style={{ color: "var(--ci-text)" }}
                      >
                        {pattern.label}
                      </span>
                      <span
                        className="shrink-0 font-semibold"
                        style={{ color: "var(--ci-text-secondary)" }}
                      >
                        {pattern.count}
                      </span>
                    </div>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: "var(--ci-subtle)" }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: accentColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Detection Trends Over Time */}
      <div
        className="rounded-xl border p-4"
        style={{
          backgroundColor: "var(--ci-card)",
          borderColor: "var(--ci-border)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3
              className="text-sm font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Detection Trends Over Time
            </h3>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Daily total transactions compared with flagged or blocked activity
              over the last 7 days.
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px]">
            <span
              className="inline-flex items-center gap-1.5"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: accentColor }}
              />
              <span>Total Activity</span>
            </span>
            <span
              className="inline-flex items-center gap-1.5"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
              <span>Flagged or Blocked</span>
            </span>
          </div>
        </div>

        {trends.length === 0 || totalTrendActivity === 0 ? (
          <EmptyChartState />
        ) : (
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trends}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="ma-total-fill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="5%"
                      stopColor={accentColor}
                      stopOpacity={0.28}
                    />
                    <stop
                      offset="95%"
                      stopColor={accentColor}
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                  <linearGradient
                    id="ma-flagged-fill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#DC2626" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#DC2626" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="totalActivity"
                  name="Total Activity"
                  stroke={accentColor}
                  strokeWidth={2}
                  fill="url(#ma-total-fill)"
                />
                <Area
                  type="monotone"
                  dataKey="flaggedOrBlocked"
                  name="Flagged or Blocked"
                  stroke="#DC2626"
                  strokeWidth={2}
                  fill="url(#ma-flagged-fill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}

function EmptyChartState() {
  return (
    <div
      className="mt-4 flex h-44 items-center justify-center rounded-xl border text-xs font-medium"
      style={{
        backgroundColor: "var(--ci-subtle)",
        borderColor: "var(--ci-border)",
        color: "var(--ci-text-secondary)",
      }}
    >
      Not enough data
    </div>
  );
}
