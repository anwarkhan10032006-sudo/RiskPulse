"use client";

import * as React from "react";
import { Bell, CheckCircle2, ClipboardCheck, ShieldAlert } from "lucide-react";
import type { DetectionOverviewMetrics } from "../types";

interface DetectionOverviewSectionProps {
  overview: DetectionOverviewMetrics;
}

export function DetectionOverviewSection({
  overview,
}: DetectionOverviewSectionProps) {
  const hasVerifiedOutcomes = overview.verifiedCaseOutcomes > 0;

  const cards = [
    {
      label: "Total Assessments",
      value:
        overview.totalAssessments > 0
          ? overview.totalAssessments.toLocaleString("en-IN")
          : "Not enough data",
      isMuted: overview.totalAssessments === 0,
      helper: "Monitored risk evaluations recorded",
      icon: ClipboardCheck,
      accent: "#7C3AED",
    },
    {
      label: "Alerts Generated",
      value: overview.alertsGenerated.toLocaleString("en-IN"),
      isMuted: false,
      helper: "Active and historical fraud alerts",
      icon: Bell,
      accent: "#D97736",
    },
    {
      label: "Confirmed Fraud Cases",
      value: hasVerifiedOutcomes
        ? overview.confirmedFraudCases.toLocaleString("en-IN")
        : "Not enough data",
      isMuted: !hasVerifiedOutcomes,
      helper: hasVerifiedOutcomes
        ? "Verified by investigators"
        : "Awaiting closed case verdicts",
      icon: ShieldAlert,
      accent: "#DC2626",
    },
    {
      label: "False-Positive Cases",
      value: hasVerifiedOutcomes
        ? overview.falsePositiveCases.toLocaleString("en-IN")
        : "Not enough data",
      isMuted: !hasVerifiedOutcomes,
      helper: hasVerifiedOutcomes
        ? "Cleared as legitimate activity"
        : "Awaiting closed case verdicts",
      icon: CheckCircle2,
      accent: "#059669",
    },
  ];

  return (
    <section aria-label="Detection Overview" className="space-y-3">
      <div>
        <h2
          className="text-base font-semibold"
          style={{ color: "var(--ci-text)" }}
        >
          Detection Overview
        </h2>
        <p
          className="text-xs"
          style={{ color: "var(--ci-text-secondary)" }}
        >
          Live summary of assessments, alerts, and verified case outcomes.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border p-4 transition-colors"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  {card.label}
                </span>
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: "var(--ci-subtle)",
                    color: card.accent,
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>

              <p
                className={
                  card.isMuted
                    ? "mt-2.5 text-sm font-semibold"
                    : "mt-2 text-2xl font-bold tracking-tight"
                }
                style={{
                  color: card.isMuted
                    ? "var(--ci-text-secondary)"
                    : "var(--ci-text)",
                }}
              >
                {card.value}
              </p>

              <p
                className="mt-1 text-[11px]"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                {card.helper}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
