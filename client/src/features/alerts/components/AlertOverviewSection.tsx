"use client";

import * as React from "react";
import { AlertOctagon, Bell, BellDot } from "lucide-react";
import type { LiveAlertRecord } from "../types";

interface AlertOverviewSectionProps {
  alerts: LiveAlertRecord[];
}

export function AlertOverviewSection({ alerts }: AlertOverviewSectionProps) {
  const totalAlerts = alerts.length;
  const unreadAlerts = alerts.filter((a) => a.isUnread).length;
  const criticalAlerts = alerts.filter((a) => a.severity === "critical").length;

  const cards = [
    {
      label: "Total Alerts",
      value: totalAlerts,
      helper: "Recorded fraud alerts",
      icon: Bell,
      accent: "#7C3AED",
    },
    {
      label: "Unread Alerts",
      value: unreadAlerts,
      helper: "Awaiting acknowledgement",
      icon: BellDot,
      accent: "#D97736",
    },
    {
      label: "Critical Alerts",
      value: criticalAlerts,
      helper: "Highest-priority incidents",
      icon: AlertOctagon,
      accent: "#DC2626",
    },
  ];

  return (
    <section aria-label="Alert Overview" className="grid gap-3.5 sm:grid-cols-3">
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
              className="mt-2 text-2xl font-bold tracking-tight"
              style={{ color: "var(--ci-text)" }}
            >
              {card.value}
            </p>
            <p
              className="mt-0.5 text-[11px]"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              {card.helper}
            </p>
          </div>
        );
      })}
    </section>
  );
}
