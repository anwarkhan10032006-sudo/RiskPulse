"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, Info, Laptop } from "lucide-react";
import type {
  BackendDevice,
  CustomerIntelligenceBundle,
  SignatureVerificationStatus,
} from "../types";

interface DeviceSecuritySectionProps {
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

function derivePublicKeyFingerprint(publicKey: string): string {
  const cleaned = publicKey
    .replace(/-----BEGIN [A-Z ]+-----/g, "")
    .replace(/-----END [A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  if (cleaned.length <= 24) return cleaned || "Not recorded";
  return `${cleaned.slice(0, 12)}...${cleaned.slice(-12)}`;
}

function getSignatureStatus(device: BackendDevice): SignatureVerificationStatus {
  const sigs = device.signatures ?? [];
  if (sigs.length === 0) return "Not registered";
  const hasActive = sigs.some((s) => s.isActive && !s.revokedAt);
  if (hasActive) return "Verified";
  const allRevoked = sigs.every((s) => Boolean(s.revokedAt) || !s.isActive);
  if (allRevoked) return "Failed";
  return "Not available";
}

function signatureBadgeClasses(status: SignatureVerificationStatus): string {
  switch (status) {
    case "Verified":
      return "border-emerald-300/70 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
    case "Failed":
      return "border-rose-300/70 bg-rose-500/12 text-rose-700 dark:text-rose-300";
    default:
      return "border-stone-300/60 bg-stone-500/10 text-stone-600 dark:text-stone-300";
  }
}

export function DeviceSecuritySection({ bundle }: DeviceSecuritySectionProps) {
  const [expandedDeviceIds, setExpandedDeviceIds] = React.useState<
    Record<string, boolean>
  >({});
  const { devices, deviceActivities } = bundle;

  function toggleDetails(deviceId: string) {
    setExpandedDeviceIds((prev) => ({
      ...prev,
      [deviceId]: !prev[deviceId],
    }));
  }

  return (
    <div className="space-y-5">
      <div
        className="flex items-start gap-3 rounded-xl border px-4 py-3.5 text-xs"
        style={{
          backgroundColor: "var(--ci-accent-soft)",
          borderColor: "var(--ci-border)",
          color: "var(--ci-text)",
        }}
      >
        <Info
          className="mt-0.5 h-4 w-4 shrink-0"
          style={{ color: "var(--ci-accent)" }}
        />
        <div className="space-y-1">
          <p className="font-semibold">
            Browser/Device Fingerprinting vs. Cryptographic Digital Signature Verification
          </p>
          <p style={{ color: "var(--ci-text-secondary)" }}>
            <strong>Device fingerprinting</strong> records browser and hardware attributes to spot unrecognised or shared devices.{" "}
            <strong>Cryptographic digital signature verification</strong> validates a signed challenge against a registered public key—a valid signature proves possession of the private key on that device, not physical human identity.
          </p>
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
              Registered Devices ({devices.length})
            </h3>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Devices associated with this customer, trust posture, sharing status, and key verification.
            </p>
          </div>
        </div>

        {devices.length === 0 ? (
          <div
            className="mt-4 flex items-center gap-3 rounded-lg border px-4 py-6"
            style={{
              backgroundColor: "var(--ci-bg)",
              borderColor: "var(--ci-border)",
            }}
          >
            <Laptop
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--ci-text-secondary)" }}
            />
            <p className="text-sm" style={{ color: "var(--ci-text-secondary)" }}>
              No devices are currently registered for this customer.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {devices.map((device) => {
              const activity = deviceActivities[device.id];
              const isShared = Boolean(activity?.isSharedDevice);
              const isNewOrUnrecognised = !device.isTrusted;
              const sigStatus = getSignatureStatus(device);
              const isExpanded = Boolean(expandedDeviceIds[device.id]);
              const signatures = device.signatures ?? [];
              const primarySig = signatures[0] ?? null;

              return (
                <div
                  key={device.id}
                  className="rounded-lg border p-4"
                  style={{
                    backgroundColor: "var(--ci-bg)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="text-sm font-semibold"
                          style={{ color: "var(--ci-text)" }}
                        >
                          {device.deviceName ?? "Unnamed Device"}
                        </span>
                        <span
                          className="rounded border px-1.5 py-0.5 font-mono text-[11px]"
                          style={{
                            backgroundColor: "var(--ci-card)",
                            borderColor: "var(--ci-border)",
                            color: "var(--ci-text-secondary)",
                          }}
                        >
                          {device.id}
                        </span>
                      </div>
                      <p
                        className="text-xs"
                        style={{ color: "var(--ci-text-secondary)" }}
                      >
                        {[device.os, device.browser].filter(Boolean).join(" · ") ||
                          "Device metadata not recorded"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          device.isTrusted
                            ? "border-emerald-300/70 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                            : "border-amber-300/70 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {device.isTrusted ? "Trusted" : "Unverified"}
                      </span>

                      {isNewOrUnrecognised ? (
                        <span className="rounded-full border border-amber-300/70 bg-amber-500/12 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                          New / Unrecognised
                        </span>
                      ) : null}

                      {isShared ? (
                        <span className="rounded-full border border-rose-300/70 bg-rose-500/12 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                          Shared ({activity.customersSeen.length} accounts)
                        </span>
                      ) : (
                        <span
                          className="rounded-full border px-2.5 py-0.5 text-xs font-medium"
                          style={{
                            backgroundColor: "var(--ci-card)",
                            borderColor: "var(--ci-border)",
                            color: "var(--ci-text-secondary)",
                          }}
                        >
                          Single account
                        </span>
                      )}

                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${signatureBadgeClasses(sigStatus)}`}
                      >
                        Signature: {sigStatus}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                    <div>
                      <span style={{ color: "var(--ci-text-secondary)" }}>
                        First Seen:{" "}
                      </span>
                      <span style={{ color: "var(--ci-text)" }}>
                        {formatDate(device.firstSeenAt)}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: "var(--ci-text-secondary)" }}>
                        Last Seen:{" "}
                      </span>
                      <span style={{ color: "var(--ci-text)" }}>
                        {formatDate(device.lastSeenAt)}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: "var(--ci-text-secondary)" }}>
                        Observed Activity:{" "}
                      </span>
                      <span style={{ color: "var(--ci-text)" }}>
                        {activity
                          ? `${activity.transactionCount} txn(s), ${activity.sessionCount} session(s)`
                          : "No activity recorded"}
                      </span>
                    </div>
                  </div>

                  <div
                    className="mt-3 border-t pt-3"
                    style={{ borderColor: "var(--ci-border)" }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDetails(device.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer"
                      style={{ color: "var(--ci-accent)" }}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      <span>Technical details</span>
                    </button>

                    {isExpanded ? (
                      <div
                        className="mt-3 grid gap-3 rounded-lg border p-3.5 text-xs sm:grid-cols-2"
                        style={{
                          backgroundColor: "var(--ci-card)",
                          borderColor: "var(--ci-border)",
                        }}
                      >
                        <div>
                          <p style={{ color: "var(--ci-text-secondary)" }}>
                            Device Fingerprint Reference
                          </p>
                          <p
                            className="mt-0.5 break-all font-mono"
                            style={{ color: "var(--ci-text)" }}
                          >
                            {device.fingerprintHash}
                          </p>
                        </div>

                        <div>
                          <p style={{ color: "var(--ci-text-secondary)" }}>
                            Public-Key Fingerprint (Private Keys Never Stored)
                          </p>
                          <p
                            className="mt-0.5 break-all font-mono"
                            style={{ color: "var(--ci-text)" }}
                          >
                            {primarySig
                              ? `${derivePublicKeyFingerprint(primarySig.publicKey)} (${primarySig.algorithm})`
                              : "No public key registered"}
                          </p>
                        </div>

                        <div>
                          <p style={{ color: "var(--ci-text-secondary)" }}>
                            Key Registration Status
                          </p>
                          <p
                            className="mt-0.5"
                            style={{ color: "var(--ci-text)" }}
                          >
                            {primarySig
                              ? `Registered on ${formatDate(primarySig.registeredAt)}`
                              : "Not registered"}
                          </p>
                        </div>

                        <div>
                          <p style={{ color: "var(--ci-text-secondary)" }}>
                            Key Revocation Status
                          </p>
                          <p
                            className="mt-0.5"
                            style={{ color: "var(--ci-text)" }}
                          >
                            {primarySig
                              ? primarySig.revokedAt
                                ? `Revoked on ${formatDate(primarySig.revokedAt)}`
                                : primarySig.isActive
                                  ? "Active (not revoked)"
                                  : "Inactive"
                              : "Not applicable"}
                          </p>
                        </div>

                        <div className="sm:col-span-2">
                          <p style={{ color: "var(--ci-text-secondary)" }}>
                            Signature Verification History
                          </p>
                          <p
                            className="mt-0.5"
                            style={{ color: "var(--ci-text)" }}
                          >
                            {signatures.length > 0
                              ? `${signatures.length} key record(s) on file · Last device activity verified ${formatDate(device.lastSeenAt)}`
                              : "No signature challenges recorded for this device."}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
