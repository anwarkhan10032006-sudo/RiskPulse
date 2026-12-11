"use client";

import * as React from "react";
import {
  formatAccountStatus,
  toSimpleRiskTier,
} from "../services/customerIntelApi";
import type { CustomerIntelligenceBundle, SimpleRiskTier } from "../types";

interface CustomerSummaryStripProps {
  bundle: CustomerIntelligenceBundle;
}

function getRiskTierStyle(tier: SimpleRiskTier): string {
  if (tier === "High") {
    return "border-rose-300/70 bg-rose-500/12 text-rose-700 dark:text-rose-300";
  }
  if (tier === "Medium") {
    return "border-amber-300/70 bg-amber-500/12 text-amber-700 dark:text-amber-300";
  }
  return "border-emerald-300/70 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
}

export function CustomerSummaryStrip({ bundle }: CustomerSummaryStripProps) {
  const { customer, devices, alerts } = bundle;
  const accountStatus = formatAccountStatus(customer);
  const riskTier = toSimpleRiskTier(customer.riskLevel, customer.riskScore);
  const activeAlertsCount = alerts.filter(
    (a) =>
      a.status === "OPEN" ||
      a.status === "ACKNOWLEDGED" ||
      a.status === "INVESTIGATING",
  ).length;

  return (
    <div
      className="rounded-xl border px-5 py-4"
      style={{
        backgroundColor: "var(--ci-card)",
        borderColor: "var(--ci-border)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              className="truncate text-lg font-semibold tracking-tight"
              style={{ color: "var(--ci-text)" }}
            >
              {customer.fullName}
            </h2>
            <span
              className="rounded-md border px-2 py-0.5 font-mono text-xs"
              style={{
                backgroundColor: "var(--ci-subtle)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text-secondary)",
              }}
            >
              {customer.externalId}
            </span>
            <span
              className="rounded-full border px-2.5 py-0.5 text-xs font-medium"
              style={{
                backgroundColor: "var(--ci-subtle)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              {accountStatus}
            </span>
          </div>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            {customer.email}
            {customer.profile?.city
              ? ` · ${customer.profile.city}${customer.profile.country ? `, ${customer.profile.country}` : ""}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <div className="text-right">
            <p
              className="text-[11px] font-medium uppercase tracking-wider"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Risk Score
            </p>
            <div className="mt-0.5 flex items-center justify-end gap-2">
              <span
                className="text-lg font-bold tabular-nums"
                style={{ color: "var(--ci-text)" }}
              >
                {Math.round(customer.riskScore)}/100
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getRiskTierStyle(riskTier)}`}
              >
                {riskTier}
              </span>
            </div>
          </div>

          <div
            className="h-8 w-px"
            style={{ backgroundColor: "var(--ci-border)" }}
          />

          <div className="text-center">
            <p
              className="text-[11px] font-medium uppercase tracking-wider"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Active Alerts
            </p>
            <p
              className="mt-0.5 text-lg font-bold tabular-nums"
              style={{
                color:
                  activeAlertsCount > 0 ? "var(--ci-accent)" : "var(--ci-text)",
              }}
            >
              {activeAlertsCount}
            </p>
          </div>

          <div
            className="h-8 w-px"
            style={{ backgroundColor: "var(--ci-border)" }}
          />

          <div className="text-center">
            <p
              className="text-[11px] font-medium uppercase tracking-wider"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Devices
            </p>
            <p
              className="mt-0.5 text-lg font-bold tabular-nums"
              style={{ color: "var(--ci-text)" }}
            >
              {devices.length}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
