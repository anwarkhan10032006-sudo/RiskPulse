export interface RawAlertCopyInput {
  title?: string | null;
  description?: string | null;
  riskLevel?: string | null;
  riskScore?: number | null;
  transaction?: {
    amount?: number;
    currency?: string;
    channel?: string;
    status?: string;
    location?: string | null;
    country?: string | null;
  } | null;
  triggeredSignals?: unknown;
}

export interface FormattedAlertCopy {
  title: string;
  reason: string;
  shortReason: string;
}

const RAW_TITLE_PATTERN =
  /^(?:LOW|MEDIUM|HIGH|CRITICAL)\s+Risk\s+Transaction\s+Indicator(?:\s*\(\d+\/100\))?$/i;

function stripTechnicalNoise(raw: string): string {
  return raw
    .replace(/\[(?:SIMULATION|SYNTHETIC DEMO)\]\s*/gi, "")
    .replace(/\s*Signals:\s*[A-Z0-9_,\s]+\.?/gi, ".")
    .replace(/\bSHARED_BENEFICIARY\b/g, "shared recipient")
    .replace(/\bSHARED_DEVICE\b/g, "shared device")
    .replace(/\bSHARED_IP\b/g, "shared network address")
    .replace(/\.\s*\./g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSignalCodes(triggeredSignals: unknown): Set<string> {
  const codes = new Set<string>();
  if (!Array.isArray(triggeredSignals)) return codes;
  for (const item of triggeredSignals) {
    if (item && typeof item === "object" && "code" in item) {
      const code = (item as { code?: unknown }).code;
      if (typeof code === "string") codes.add(code);
    }
  }
  return codes;
}

function extractFirstSignalDescription(triggeredSignals: unknown): string | null {
  if (!Array.isArray(triggeredSignals)) return null;
  for (const item of triggeredSignals) {
    if (item && typeof item === "object" && "description" in item) {
      const desc = (item as { description?: unknown }).description;
      if (typeof desc === "string" && desc.trim()) {
        return stripTechnicalNoise(desc);
      }
    }
  }
  return null;
}

/**
 * Shared plain-English alert formatter used across Dashboard Recent Alerts,
 * the Alerts page, and real-time TopNav notifications so every alert renders
 * identically without raw indicator titles or internal signal codes.
 */
export function formatAlertCopy(input: RawAlertCopyInput): FormattedAlertCopy {
  const rawTitle = stripTechnicalNoise(input.title ?? "");
  const rawDesc = stripTechnicalNoise(input.description ?? "");
  const codes = extractSignalCodes(input.triggeredSignals);

  const tx = input.transaction;
  const txVerb =
    tx?.status?.toUpperCase() === "BLOCKED" || (input.riskScore ?? 0) >= 85
      ? "Blocked"
      : "Flagged";

  let title = rawTitle;
  if (!title || RAW_TITLE_PATTERN.test(title)) {
    if (
      codes.has("LOCATION_IMPOSSIBLE_TRAVEL") ||
      codes.has("LOCATION_COUNTRY_MISMATCH")
    ) {
      title = `${txVerb} Overseas Transfer & Location Mismatch`;
    } else if (codes.has("TX_CROSS_ACCOUNT_CORRELATION")) {
      title = `${txVerb} Transfer Linked to Shared Account Details`;
    } else if (codes.has("TX_RAPID_FUND_MOVEMENT")) {
      title = "Rapid Outgoing Transfers to New Recipients";
    } else if (codes.has("TX_NEW_BENEFICIARY_RAPID_TRANSFER")) {
      title = `${txVerb} Immediate Transfer to New Unverified Recipient`;
    } else if (
      codes.has("VELOCITY_CRITICAL_BURST") ||
      codes.has("TX_SPLITTING_STRUCTURING")
    ) {
      title = "Rapid Burst of Repeated Transfers";
    } else if (codes.has("DEVICE_UNTRUSTED_HIGH_VALUE")) {
      title = `${txVerb} High-Value Transfer from Unrecognised Device`;
    } else if (tx?.channel) {
      title = `${txVerb} High-Risk ${tx.channel} Transfer`;
    } else {
      title = "Suspicious Account Activity Detected";
    }
  }

  let reason = rawDesc;
  if (
    !reason ||
    /^Elevated risk indicator triggered/i.test(reason) ||
    /^Grouped indicator/i.test(reason)
  ) {
    const firstSignal = extractFirstSignalDescription(input.triggeredSignals);
    if (tx && typeof tx.amount === "number") {
      const amountText = `${tx.currency ?? "INR"} ${Math.round(tx.amount).toLocaleString("en-IN")}`;
      const locationText = tx.location
        ? ` from ${tx.location}${tx.country ? `, ${tx.country}` : ""}`
        : "";
      reason = firstSignal
        ? `${txVerb} ${amountText} ${tx.channel ?? "account"} transfer${locationText}. ${firstSignal}`
        : `${txVerb} ${amountText} ${tx.channel ?? "account"} transfer${locationText} due to unusual risk activity.`;
    } else if (firstSignal) {
      reason = firstSignal;
    } else {
      reason =
        "Unusual transaction or account behaviour was detected and requires investigator review.";
    }
  }

  const shortReason =
    reason.length > 130 ? `${reason.slice(0, 127).trimEnd()}…` : reason;

  return { title, reason, shortReason };
}
