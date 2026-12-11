"use client";

import * as React from "react";
import { AlertCircle, Clock } from "lucide-react";
import type { CustomerIntelligenceBundle } from "../types";

interface BehaviouralDnaSectionProps {
  bundle: CustomerIntelligenceBundle;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "Not recorded";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCurrency(amount?: number | null, currency = "INR"): string {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "Not recorded";
  return `${currency} ${amount.toLocaleString()}`;
}

export function BehaviouralDnaSection({ bundle }: BehaviouralDnaSectionProps) {
  const {
    customer,
    devices,
    transactions,
    behaviourEvents,
    behaviourAnalysis,
    riskAssessments,
    timeline,
  } = bundle;

  const currency = customer.profile?.preferredCurrency ?? "INR";
  const latestTx = transactions[0] ?? null;
  const trustedDeviceCount = devices.filter((d) => d.isTrusted).length;
  const untrustedDeviceCount = devices.filter((d) => !d.isTrusted).length;
  const sessionEvents = timeline.filter((item) => item.type === "SESSION");
  const beneficiaries = customer.beneficiaries ?? [];
  const latestBeneficiary = beneficiaries[0] ?? null;

  const latestAssessment = riskAssessments[0] ?? null;
  const triggeredSignals = Array.isArray(latestAssessment?.triggeredSignals)
    ? latestAssessment.triggeredSignals
    : [];
  const behaviouralRiskPoints = triggeredSignals
    .filter((s: { category?: string }) =>
      ["BEHAVIOUR", "PROFILE_CHANGE", "VELOCITY"].includes(
        String(s?.category ?? "").toUpperCase(),
      ),
    )
    .reduce(
      (sum: number, s: { points?: number }) => sum + (Number(s?.points) || 0),
      0,
    );

  const hasSufficientBaseline = behaviourAnalysis.hasBaseline;
  const behaviouralStatus = !hasSufficientBaseline
    ? "Insufficient history"
    : behaviourAnalysis.deviationDetected
      ? "Deviation detected"
      : "Within normal range";

  return (
    <div className="space-y-5">
      <div
        className="rounded-xl border p-5"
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
              Behavioural DNA
            </h3>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Comparison between established account patterns and recent observed activity.
            </p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              behaviourAnalysis.deviationDetected
                ? "border-amber-300/70 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                : hasSufficientBaseline
                  ? "border-emerald-300/70 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                  : "border-stone-300/60 bg-stone-500/10 text-stone-600 dark:text-stone-300"
            }`}
          >
            Status: {behaviouralStatus}
          </span>
        </div>

        {!hasSufficientBaseline ? (
          <div
            className="mt-4 flex items-center gap-3 rounded-lg border px-4 py-3.5 text-sm"
            style={{
              backgroundColor: "var(--ci-accent-soft)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            <AlertCircle
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--ci-accent)" }}
            />
            <p>Insufficient history to establish a reliable behavioural baseline.</p>
          </div>
        ) : null}

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {/* NORMAL BEHAVIOUR */}
          <div
            className="rounded-lg border p-4"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
            }}
          >
            <p
              className="text-xs font-bold uppercase tracking-wider"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              NORMAL BEHAVIOUR
            </p>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Expected average transaction
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {customer.profile?.averageTransactionAmount
                    ? formatCurrency(
                        customer.profile.averageTransactionAmount,
                        currency,
                      )
                    : "Not set"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Expected monthly volume
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {customer.profile?.expectedMonthlyVolume
                    ? formatCurrency(
                        customer.profile.expectedMonthlyVolume,
                        currency,
                      )
                    : "Not set"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Home location
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {[customer.profile?.city, customer.profile?.country]
                    .filter(Boolean)
                    .join(", ") || "Not recorded"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Usual trusted devices
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {trustedDeviceCount} trusted device(s)
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Baseline interaction speed
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {hasSufficientBaseline &&
                  behaviourAnalysis.baseline.avgDurationMs !== null
                    ? `${Math.round(behaviourAnalysis.baseline.avgDurationMs)} ms (${behaviourAnalysis.baseline.eventCount} events)`
                    : "Insufficient history"}
                </dd>
              </div>
            </dl>
          </div>

          {/* RECENT BEHAVIOUR */}
          <div
            className="rounded-lg border p-4"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
            }}
          >
            <p
              className="text-xs font-bold uppercase tracking-wider"
              style={{ color: "var(--ci-accent)" }}
            >
              RECENT BEHAVIOUR
            </p>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Latest transaction
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {latestTx
                    ? `${formatCurrency(latestTx.amount, latestTx.currency)} (${latestTx.channel})`
                    : "No transactions"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Recent transaction location
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {latestTx
                    ? [latestTx.location, latestTx.country]
                        .filter(Boolean)
                        .join(", ") || "Not recorded"
                    : "None"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Recent logins / sessions
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {sessionEvents.length > 0
                    ? `${sessionEvents.length} session(s) · Last ${formatDate(sessionEvents[0].timestamp)}`
                    : "No session records"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Unverified devices
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {untrustedDeviceCount} device(s)
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Beneficiary / profile changes
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {customer.profile?.lastProfileChangeAt
                    ? formatDate(customer.profile.lastProfileChangeAt)
                    : latestBeneficiary
                      ? `Added ${formatDate(latestBeneficiary.addedAt)}`
                      : "None recorded"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--ci-text-secondary)" }}>
                  Recent interaction window
                </dt>
                <dd className="font-medium" style={{ color: "var(--ci-text)" }}>
                  {behaviourAnalysis.recentWindow.eventCount > 0
                    ? `${behaviourAnalysis.recentWindow.eventCount} event(s)${
                        behaviourAnalysis.recentWindow.avgDurationMs !== null
                          ? ` · avg ${Math.round(behaviourAnalysis.recentWindow.avgDurationMs)} ms`
                          : ""
                      }`
                    : "No recent events"}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Important Deviations & Contribution to Risk */}
      <div
        className="rounded-xl border p-5"
        style={{
          backgroundColor: "var(--ci-card)",
          borderColor: "var(--ci-border)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            className="text-sm font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            Important Deviations
          </h3>
          <span
            className="text-xs font-medium"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Contribution to Risk Assessment:{" "}
            <strong style={{ color: "var(--ci-text)" }}>
              +{behaviouralRiskPoints} pts
            </strong>
          </span>
        </div>

        {behaviourAnalysis.indicators.length === 0 ? (
          <p
            className="mt-3 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            No behavioural deviations flagged from recorded events.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {behaviourAnalysis.indicators.map((indicator) => (
              <div
                key={indicator.code}
                className="rounded-lg border p-3.5"
                style={{
                  backgroundColor: "var(--ci-bg)",
                  borderColor: "var(--ci-border)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-xs font-semibold"
                    style={{ color: "var(--ci-text)" }}
                  >
                    {indicator.code.replace(/_/g, " ")}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 text-[11px]"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    <Clock className="h-3 w-3" />
                    <span>
                      {formatDate(
                        behaviourEvents[0]?.timestamp ?? customer.updatedAt,
                      )}
                    </span>
                  </span>
                </div>
                <p
                  className="mt-1.5 text-xs leading-relaxed"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  {indicator.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
