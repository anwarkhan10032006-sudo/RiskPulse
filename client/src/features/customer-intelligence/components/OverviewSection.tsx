"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import {
  formatAccountStatus,
  toSimpleRiskTier,
} from "../services/customerIntelApi";
import type { CustomerIntelligenceBundle, ImportantFinding } from "../types";

interface OverviewSectionProps {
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

function deriveTopFindings(bundle: CustomerIntelligenceBundle): ImportantFinding[] {
  const findings: ImportantFinding[] = [];

  // 1. Active alerts (highest priority)
  const activeAlerts = bundle.alerts
    .filter(
      (a) =>
        a.status === "OPEN" ||
        a.status === "ACKNOWLEDGED" ||
        a.status === "INVESTIGATING",
    )
    .sort((a, b) => b.riskScore - a.riskScore);

  for (const alert of activeAlerts) {
    findings.push({
      id: `alert-${alert.id}`,
      title: alert.title,
      explanation: alert.description,
      timestamp: alert.createdAt,
      severity: toSimpleRiskTier(alert.riskLevel, alert.riskScore),
      source: "Alert",
    });
  }

  // 2. Identity & face verification discrepancies
  const faceMatchUpper = (bundle.customer.faceMatchStatus ?? "").toUpperCase();
  const livenessUpper = (bundle.customer.livenessStatus ?? "").toUpperCase();
  if (
    faceMatchUpper === "FAILED" ||
    livenessUpper === "FAILED" ||
    bundle.customer.kycStatus.toUpperCase() === "REJECTED"
  ) {
    findings.push({
      id: `identity-failed-${bundle.customer.id}`,
      title: "Identity or face verification check failed",
      explanation:
        bundle.customer.verificationSummary ||
        "Facial comparison or passive presentation checks did not pass and require manual confirmation.",
      timestamp: bundle.customer.lastVerifiedAt ?? bundle.customer.updatedAt,
      severity: "High",
      source: "Identity",
    });
  } else if (
    faceMatchUpper === "REVIEW_REQUIRED" ||
    livenessUpper === "REVIEW_REQUIRED"
  ) {
    findings.push({
      id: `identity-review-${bundle.customer.id}`,
      title: "Identity verification requires manual review",
      explanation:
        bundle.customer.verificationSummary ||
        "Facial comparison or liveness check was inconclusive and should be confirmed by an investigator.",
      timestamp: bundle.customer.lastVerifiedAt ?? bundle.customer.updatedAt,
      severity: "Medium",
      source: "Identity",
    });
  }

  // 3. Shared or unrecognised devices
  for (const device of bundle.devices) {
    const act = bundle.deviceActivities[device.id];
    if (act?.isSharedDevice) {
      findings.push({
        id: `shared-dev-${device.id}`,
        title: `Shared device observed (${device.deviceName ?? "Unlabelled device"})`,
        explanation: `This device has been used across ${act.customersSeen.length} customer accounts. Shared access is an investigative indicator and requires context review.`,
        timestamp: device.lastSeenAt,
        severity: "High",
        source: "Device",
      });
    } else if (!device.isTrusted) {
      findings.push({
        id: `untrusted-dev-${device.id}`,
        title: `Unrecognised device registered (${device.deviceName ?? "Device"})`,
        explanation: `Device (${device.os ?? "Unknown OS"}, ${device.browser ?? "Unknown browser"}) has not yet been marked as trusted.`,
        timestamp: device.firstSeenAt,
        severity: "Medium",
        source: "Device",
      });
    }
  }

  // 3. Recent profile or beneficiary changes
  if (bundle.customer.profile?.lastProfileChangeAt) {
    findings.push({
      id: `profile-change-${bundle.customer.id}`,
      title: "Recent profile or beneficiary update",
      explanation:
        "Account profile or payee details were modified recently, which increases review priority when followed by high-value transfers.",
      timestamp: bundle.customer.profile.lastProfileChangeAt,
      severity: "Medium",
      source: "Profile",
    });
  }

  // 4. Behavioural indicators
  for (const indicator of bundle.behaviourAnalysis.indicators) {
    findings.push({
      id: `beh-${indicator.code}`,
      title: indicator.code.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()),
      explanation: indicator.description,
      timestamp:
        bundle.behaviourEvents[0]?.timestamp ?? bundle.customer.updatedAt,
      severity:
        indicator.severity === "HIGH"
          ? "High"
          : indicator.severity === "MEDIUM"
            ? "Medium"
            : "Low",
      source: "Behaviour",
    });
  }

  // Return strictly at most top 3 findings
  return findings.slice(0, 3);
}

export function OverviewSection({ bundle }: OverviewSectionProps) {
  const { customer, devices, alerts } = bundle;
  const accountStatus = formatAccountStatus(customer);
  const riskTier = toSimpleRiskTier(customer.riskLevel, customer.riskScore);
  const activeAlertsCount = alerts.filter(
    (a) =>
      a.status === "OPEN" ||
      a.status === "ACKNOWLEDGED" ||
      a.status === "INVESTIGATING",
  ).length;
  const topFindings = React.useMemo(() => deriveTopFindings(bundle), [bundle]);

  const summaryFields = [
    { label: "Customer Name", value: customer.fullName },
    { label: "Customer ID", value: customer.externalId, mono: true },
    { label: "Account Status", value: accountStatus },
    { label: "Registration Date", value: formatDate(customer.createdAt) },
    { label: "Overall Risk Score", value: `${Math.round(customer.riskScore)}/100` },
    { label: "Risk Classification", value: riskTier },
    { label: "Active Alerts", value: String(activeAlertsCount) },
    { label: "Registered Devices", value: String(devices.length) },
  ];

  return (
    <div className="space-y-5">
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
          Customer Summary
        </h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {summaryFields.map((field) => (
            <div
              key={field.label}
              className="rounded-lg border px-3.5 py-3"
              style={{
                backgroundColor: "var(--ci-bg)",
                borderColor: "var(--ci-border)",
              }}
            >
              <p
                className="text-[11px] font-medium"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                {field.label}
              </p>
              <p
                className={`mt-1 text-sm font-semibold ${field.mono ? "font-mono" : ""}`}
                style={{ color: "var(--ci-text)" }}
              >
                {field.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div
        className="rounded-xl border p-5"
        style={{
          backgroundColor: "var(--ci-card)",
          borderColor: "var(--ci-border)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3
              className="text-sm font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Important Findings
            </h3>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Top findings from alerts, devices, and recent account changes (max 3).
            </p>
          </div>
          <span
            className="rounded-full border px-2.5 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: "var(--ci-subtle)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text-secondary)",
            }}
          >
            {topFindings.length} of 3
          </span>
        </div>

        {topFindings.length === 0 ? (
          <div
            className="mt-4 flex items-center gap-3 rounded-lg border px-4 py-4"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
            }}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <p className="text-sm" style={{ color: "var(--ci-text)" }}>
              No notable risk findings recorded for this customer.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {topFindings.map((finding) => (
              <div
                key={finding.id}
                className="rounded-lg border p-4"
                style={{
                  backgroundColor: "var(--ci-bg)",
                  borderColor: "var(--ci-border)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className="h-4 w-4 shrink-0"
                      style={{
                        color:
                          finding.severity === "High"
                            ? "#DC2626"
                            : "var(--ci-accent)",
                      }}
                    />
                    <span
                      className="text-sm font-semibold"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {finding.title}
                    </span>
                    <span
                      className="rounded-full border px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: "var(--ci-card)",
                        borderColor: "var(--ci-border)",
                        color: "var(--ci-text-secondary)",
                      }}
                    >
                      {finding.source}
                    </span>
                  </div>
                  <span
                    className="inline-flex items-center gap-1 text-xs"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    <Clock className="h-3 w-3" />
                    <span>{formatDate(finding.timestamp)}</span>
                  </span>
                </div>
                <p
                  className="mt-2 text-xs leading-relaxed"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  {finding.explanation}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
