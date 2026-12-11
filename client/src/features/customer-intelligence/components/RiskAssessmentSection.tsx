"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, CheckSquare, FileWarning, ShieldAlert } from "lucide-react";
import { toSimpleRiskTier } from "../services/customerIntelApi";
import type {
  CustomerIntelligenceBundle,
  TriggeredSignalItem,
} from "../types";

interface RiskAssessmentSectionProps {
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

export function RiskAssessmentSection({ bundle }: RiskAssessmentSectionProps) {
  const {
    customer,
    riskAssessments,
    alerts,
    devices,
    behaviourAnalysis,
    transactions,
  } = bundle;

  // Strictly display backend score — never compute an independent frontend score
  const latestAssessment = riskAssessments[0] ?? null;
  const displayedScore = Math.round(
    latestAssessment?.riskScore ?? customer.riskScore,
  );
  const riskTier = toSimpleRiskTier(
    latestAssessment?.riskLevel ?? customer.riskLevel,
    displayedScore,
  );

  const signals: TriggeredSignalItem[] = Array.isArray(
    latestAssessment?.triggeredSignals,
  )
    ? (latestAssessment.triggeredSignals as TriggeredSignalItem[])
    : [];

  const explanations: string[] = Array.isArray(latestAssessment?.explanations)
    ? (latestAssessment.explanations as string[])
    : [];

  // Supporting evidence derived strictly from backend records
  const supportingEvidence: string[] = [];
  if (latestAssessment) {
    supportingEvidence.push(
      `Latest assessment recorded on ${formatDate(latestAssessment.createdAt)} (${signals.length} contributing signal(s)).`,
    );
  }
  if (transactions.length > 0) {
    supportingEvidence.push(
      `${transactions.length} transaction record(s) evaluated for this account.`,
    );
  }
  if (devices.length > 0) {
    supportingEvidence.push(
      `${devices.length} registered device record(s) linked to this customer.`,
    );
  }
  if (alerts.length > 0) {
    supportingEvidence.push(
      `${alerts.length} alert record(s) associated with this account.`,
    );
  }
  const hasRefFace = Boolean(
    customer.referenceFaceImage || customer.hasReferenceFace,
  );
  const faceMatchStatus = (customer.faceMatchStatus ?? "NOT_AVAILABLE").toUpperCase();
  const livenessStatus = (customer.livenessStatus ?? "NOT_AVAILABLE").toUpperCase();
  if (faceMatchStatus !== "NOT_AVAILABLE") {
    const scorePart =
      typeof customer.faceMatchScore === "number"
        ? ` (${Math.round(customer.faceMatchScore)}/100 indicator)`
        : "";
    supportingEvidence.push(
      `Identity & face match status: ${faceMatchStatus.replace(/_/g, " ").toLowerCase()}${scorePart}; liveness: ${livenessStatus.replace(/_/g, " ").toLowerCase()}.`,
    );
  } else if (hasRefFace) {
    supportingEvidence.push(
      "Reference face photo is enrolled on the customer profile.",
    );
  }

  // Missing evidence gaps (transparent investigative framing)
  const missingEvidence: string[] = [];
  if (!hasRefFace) {
    missingEvidence.push(
      "No customer reference face photo has been enrolled for visual comparison.",
    );
  } else if (faceMatchStatus === "NOT_AVAILABLE") {
    missingEvidence.push(
      "Live face matching and presentation check have not yet been executed against the enrolled reference photo.",
    );
  }
  if (livenessStatus === "REVIEW_REQUIRED") {
    missingEvidence.push(
      "Liveness check requires live camera capture or out-of-band confirmation (static photo or inconclusive cues).",
    );
  }
  if (!behaviourAnalysis.hasBaseline) {
    missingEvidence.push(
      "Insufficient historical behavioural events to build a full baseline.",
    );
  }
  if (devices.length === 0) {
    missingEvidence.push("No registered device telemetry recorded.");
  }
  if (!devices.some((d) => (d.signatures ?? []).some((s) => s.isActive))) {
    missingEvidence.push(
      "No active cryptographic device public key registered.",
    );
  }

  // Evidence-based recommended investigator actions (never declaring fraud automatically)
  const recommendedActions: string[] = [];
  if (riskTier === "High") {
    recommendedActions.push(
      "Contact the customer via a verified out-of-band phone channel to confirm recent high-value transfers.",
    );
    recommendedActions.push(
      "Review linked accounts and shared beneficiaries in the Investigations workspace before taking permanent account action.",
    );
  } else if (riskTier === "Medium") {
    recommendedActions.push(
      "Review recent transfer amounts and unrecognised devices against customer profile expectations.",
    );
  } else {
    recommendedActions.push(
      "Continue standard ongoing monitoring; no immediate intervention is indicated by current signals.",
    );
  }
  if (alerts.some((a) => a.status === "OPEN")) {
    recommendedActions.push(
      "Triage open alerts and record findings or investigator feedback once customer confirmation is obtained.",
    );
  }

  return (
    <div className="space-y-5">
      {/* Backend Score Header */}
      <div
        className="rounded-xl border p-5"
        style={{
          backgroundColor: "var(--ci-card)",
          borderColor: "var(--ci-border)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3
              className="text-sm font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Overall Risk Assessment
            </h3>
            <p
              className="mt-1 max-w-2xl text-xs leading-relaxed"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Score returned directly by the server risk engine. This value is an
              investigative risk indicator—not a calibrated probability of fraud
              and not standalone proof of wrongdoing.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span
              className="text-3xl font-bold tabular-nums"
              style={{ color: "var(--ci-text)" }}
            >
              {displayedScore}/100
            </span>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                riskTier === "High"
                  ? "border-rose-300/70 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                  : riskTier === "Medium"
                    ? "border-amber-300/70 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                    : "border-emerald-300/70 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
              }`}
            >
              {riskTier}
            </span>
          </div>
        </div>

        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: "var(--ci-subtle)" }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${Math.min(100, Math.max(2, displayedScore))}%`,
              backgroundColor:
                riskTier === "High"
                  ? "#DC2626"
                  : riskTier === "Medium"
                    ? "var(--ci-accent)"
                    : "#10B981",
            }}
          />
        </div>

        {explanations.length > 0 ? (
          <p
            className="mt-3 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            {explanations[0]}
          </p>
        ) : null}
      </div>

      {/* Main Contributing Signals + Related Alerts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <h3
            className="text-sm font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            Main Contributing Signals
          </h3>
          {signals.length === 0 ? (
            <p
              className="mt-3 text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              No risk signals triggered on the latest assessment.
            </p>
          ) : (
            <ol className="mt-3 space-y-2.5">
              {signals.map((sig, index) => (
                <li
                  key={`${sig.code}-${index}`}
                  className="rounded-lg border p-3"
                  style={{
                    backgroundColor: "var(--ci-bg)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-semibold"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {index + 1}. {sig.code.replace(/_/g, " ")}
                    </span>
                    <span
                      className="font-mono text-xs font-semibold"
                      style={{ color: "var(--ci-accent)" }}
                    >
                      +{sig.points} pts
                    </span>
                  </div>
                  <p
                    className="mt-1 text-xs"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    {sig.description}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3
              className="text-sm font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Related Alerts ({alerts.length})
            </h3>
            <Link
              href={`/fraud-intelligence?customerId=${encodeURIComponent(customer.id)}`}
              className="inline-flex items-center gap-1 text-xs font-semibold hover:opacity-80"
              style={{ color: "var(--ci-accent)" }}
            >
              <span>Open Investigations</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {alerts.length === 0 ? (
            <p
              className="mt-3 text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              No alerts linked to this customer.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-lg border p-3"
                  style={{
                    backgroundColor: "var(--ci-bg)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-semibold"
                      style={{ color: "var(--ci-text)" }}
                    >
                      <ShieldAlert
                        className="h-3.5 w-3.5"
                        style={{ color: "var(--ci-accent)" }}
                      />
                      <span>{alert.title}</span>
                    </span>
                    <span
                      className="rounded-full border px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: "var(--ci-card)",
                        borderColor: "var(--ci-border)",
                        color: "var(--ci-text-secondary)",
                      }}
                    >
                      {alert.status}
                    </span>
                  </div>
                  <p
                    className="mt-1 text-xs"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    {alert.description}
                  </p>
                  <p
                    className="mt-1 text-[11px]"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    {formatDate(alert.createdAt)} · Score {Math.round(alert.riskScore)}/100
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Supporting Evidence, Missing Evidence & Recommended Actions */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <h4
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: "var(--ci-text)" }}
          >
            Supporting Evidence
          </h4>
          <ul
            className="mt-3 list-disc space-y-1.5 pl-4 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            {supportingEvidence.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <h4
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
            style={{ color: "var(--ci-text)" }}
          >
            <FileWarning
              className="h-3.5 w-3.5"
              style={{ color: "var(--ci-accent)" }}
            />
            <span>Missing Evidence</span>
          </h4>
          <ul
            className="mt-3 list-disc space-y-1.5 pl-4 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            {missingEvidence.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <h4
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
            style={{ color: "var(--ci-text)" }}
          >
            <CheckSquare
              className="h-3.5 w-3.5"
              style={{ color: "var(--ci-accent)" }}
            />
            <span>Recommended Investigator Actions</span>
          </h4>
          <ul
            className="mt-3 list-disc space-y-1.5 pl-4 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            {recommendedActions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
