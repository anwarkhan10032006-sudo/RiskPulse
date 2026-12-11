"use client";

import * as React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type {
  CustomerIntelligenceBundle,
  VerificationBadgeStatus,
} from "../types";

interface IdentityVerificationSectionProps {
  bundle: CustomerIntelligenceBundle;
}

function mapKycToBadge(kycStatus: string): VerificationBadgeStatus {
  const upper = kycStatus.toUpperCase();
  if (upper === "VERIFIED") return "Verified";
  if (upper === "REJECTED") return "Failed";
  if (upper === "FLAGGED") return "Review required";
  if (upper === "PENDING") return "Pending";
  return "Not available";
}

function statusBadgeClasses(status: VerificationBadgeStatus): string {
  switch (status) {
    case "Verified":
      return "border-emerald-300/70 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
    case "Failed":
      return "border-rose-300/70 bg-rose-500/12 text-rose-700 dark:text-rose-300";
    case "Review required":
      return "border-amber-300/70 bg-amber-500/12 text-amber-700 dark:text-amber-300";
    case "Pending":
      return "border-sky-300/70 bg-sky-500/12 text-sky-700 dark:text-sky-300";
    default:
      return "border-stone-300/60 bg-stone-500/10 text-stone-600 dark:text-stone-300";
  }
}

function formatTimestamp(iso?: string | null): string {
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

export function IdentityVerificationSection({
  bundle,
}: IdentityVerificationSectionProps) {
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const { customer } = bundle;
  const kycBadge = mapKycToBadge(customer.kycStatus);

  const failedChecks: string[] = [];
  const inconclusiveChecks: string[] = [];

  if (customer.kycStatus.toUpperCase() === "REJECTED") {
    failedChecks.push("Identity verification rejected");
  }
  if (customer.kycStatus.toUpperCase() === "FLAGGED") {
    inconclusiveChecks.push("Identity record flagged for manual review");
  }
  if (customer.kycStatus.toUpperCase() === "PENDING") {
    inconclusiveChecks.push("Identity verification pending completion");
  }

  const unverifiedBeneficiaries = (customer.beneficiaries ?? []).filter(
    (b) => !b.isVerified,
  );
  if (unverifiedBeneficiaries.length > 0) {
    inconclusiveChecks.push(
      `${unverifiedBeneficiaries.length} linked beneficiary account(s) not yet verified`,
    );
  }

  // Face detection, face matching, and liveness are not implemented in backend;
  // report honestly as "Not available" and never request camera access automatically.
  const verificationRows: Array<{
    label: string;
    status: VerificationBadgeStatus;
    note: string;
  }> = [
    {
      label: "Identity verification status",
      status: kycBadge,
      note: `Recorded account KYC status: ${customer.kycStatus}`,
    },
    {
      label: "Face detection result",
      status: "Not available",
      note: "No automated face detection record stored for this profile.",
    },
    {
      label: "Face matching result",
      status: "Not available",
      note: "Automated facial matching is not enabled on the server.",
    },
    {
      label: "Liveness verification result",
      status: "Not available",
      note: "Server-verified liveness is not enabled. Camera is never accessed automatically.",
    },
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3
              className="text-sm font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Identity &amp; Verification Checks
            </h3>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Recorded identity verification outcomes from the customer profile.
            </p>
          </div>
          <span
            className="text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Last updated: {formatTimestamp(customer.updatedAt)}
          </span>
        </div>

        <div className="mt-4 divide-y" style={{ borderColor: "var(--ci-border)" }}>
          {verificationRows.map((row) => (
            <div
              key={row.label}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              style={{ borderColor: "var(--ci-border)" }}
            >
              <div>
                <p
                  className="text-sm font-medium"
                  style={{ color: "var(--ci-text)" }}
                >
                  {row.label}
                </p>
                <p
                  className="text-xs"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  {row.note}
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClasses(row.status)}`}
              >
                {row.status}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div
            className="rounded-lg border p-3.5"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
            }}
          >
            <p
              className="text-xs font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Failed checks ({failedChecks.length})
            </p>
            {failedChecks.length === 0 ? (
              <p
                className="mt-1 text-xs"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                None recorded.
              </p>
            ) : (
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-rose-600">
                {failedChecks.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>

          <div
            className="rounded-lg border p-3.5"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
            }}
          >
            <p
              className="text-xs font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Inconclusive or pending checks ({inconclusiveChecks.length})
            </p>
            {inconclusiveChecks.length === 0 ? (
              <p
                className="mt-1 text-xs"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                None recorded.
              </p>
            ) : (
              <ul
                className="mt-1.5 list-disc space-y-1 pl-4 text-xs"
                style={{ color: "var(--ci-accent)" }}
              >
                {inconclusiveChecks.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div
          className="mt-5 border-t pt-4"
          style={{ borderColor: "var(--ci-border)" }}
        >
          <button
            type="button"
            onClick={() => setDetailsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer"
            style={{ color: "var(--ci-accent)" }}
          >
            {detailsOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
            <span>View verification details</span>
          </button>

          {detailsOpen ? (
            <div
              className="mt-3 grid gap-3 rounded-lg border p-4 text-xs sm:grid-cols-2"
              style={{
                backgroundColor: "var(--ci-bg)",
                borderColor: "var(--ci-border)",
              }}
            >
              <div>
                <p style={{ color: "var(--ci-text-secondary)" }}>
                  Internal Record ID
                </p>
                <p
                  className="mt-0.5 font-mono"
                  style={{ color: "var(--ci-text)" }}
                >
                  {customer.id}
                </p>
              </div>
              <div>
                <p style={{ color: "var(--ci-text-secondary)" }}>
                  Contact Phone
                </p>
                <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                  {customer.phone || "Not recorded"}
                </p>
              </div>
              <div>
                <p style={{ color: "var(--ci-text-secondary)" }}>Address</p>
                <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                  {[
                    customer.profile?.address,
                    customer.profile?.city,
                    customer.profile?.country,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Not recorded"}
                </p>
              </div>
              <div>
                <p style={{ color: "var(--ci-text-secondary)" }}>
                  Last Profile Modification
                </p>
                <p className="mt-0.5" style={{ color: "var(--ci-text)" }}>
                  {formatTimestamp(customer.profile?.lastProfileChangeAt)}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
