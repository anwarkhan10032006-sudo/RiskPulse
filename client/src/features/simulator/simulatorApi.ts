import { apiClient } from "@/lib/apiClient";
import type {
  DetectionOutcomeLabel,
  SimpleRiskBand,
  SimulationRunRecord,
  SimulationScenarioCode,
  SimulatorScenarioItem,
} from "./types";

export const PREDEFINED_SCENARIOS: SimulatorScenarioItem[] = [
  {
    code: "ACCOUNT_TAKEOVER",
    name: "Account Takeover",
    description:
      "Unrecognised device login and sudden location jump followed by a large transfer.",
  },
  {
    code: "COORDINATED_MULTI_ACCOUNT",
    name: "Multiple Account Fraud",
    description:
      "Coordinated high-value transfers sent from separate accounts sharing network details.",
  },
  {
    code: "SUSPICIOUS_BENEFICIARY_MOD",
    name: "Suspicious Beneficiary Change",
    description:
      "New unverified payee added right after a profile change with an immediate payout.",
  },
  {
    code: "RAPID_VELOCITY",
    name: "Rapid Transaction Activity",
    description:
      "Burst of repeated transfers sent within minutes to test rapid activity detection.",
  },
  {
    code: "SHARED_DEVICE_ACROSS_ACCOUNTS",
    name: "Shared Device Across Accounts",
    description:
      "Multiple accounts submitting high-risk transfers from the same unrecognised device.",
  },
  {
    code: "MONEY_MULE_CHAIN",
    name: "Money Transfer Chain",
    description:
      "Rapid outward transfers dispersing funds across several newly added recipients.",
  },
];

const SCENARIO_DISPLAY_NAMES: Record<string, string> = Object.fromEntries(
  PREDEFINED_SCENARIOS.map((item) => [item.code, item.name]),
);

const HUMAN_FINDING_BY_RULE: Record<string, string> = {
  DEVICE_UNTRUSTED_HIGH_VALUE:
    "High-value transfer attempted from an unrecognised device.",
  DEVICE_UNTRUSTED: "Activity originated from an unverified device.",
  DEVICE_MISSING_SIGNATURE:
    "Device lacked a verified digital key during a high-value transfer.",
  IP_NEW_UNSEEN_ADDRESS:
    "Transfer originated from a network address not seen in prior account activity.",
  LOCATION_IMPOSSIBLE_TRAVEL:
    "Unusual location jump detected in a short period between transactions.",
  LOCATION_COUNTRY_MISMATCH:
    "Transaction location differed from the customer's usual country.",
  CONTEXT_RECENT_PROFILE_CHANGE:
    "Account profile details were changed shortly before the transfer.",
  CONTEXT_BEHAVIOURAL_DEVIATION:
    "Recent session timing differed sharply from normal customer interaction.",
  TX_CROSS_ACCOUNT_CORRELATION:
    "Transfer shared device, network, or recipient details with another flagged account.",
  AMOUNT_HIGH_DEVIATION:
    "Transfer amount was significantly higher than the customer's typical transactions.",
  AMOUNT_EXTREME_DEVIATION:
    "Transfer amount far exceeded the customer's normal spending pattern.",
  AMOUNT_MONTHLY_VOLUME_SPIKE:
    "Transfer pushed activity close to or above expected monthly volume.",
  TX_NEW_BENEFICIARY_RAPID_TRANSFER:
    "High-value payout sent shortly after adding an unverified recipient.",
  TX_RAPID_FUND_MOVEMENT:
    "Funds moved rapidly across multiple outgoing recipients in a short window.",
  TX_SPLITTING_STRUCTURING:
    "Multiple smaller transfers were sent in quick succession.",
  VELOCITY_CRITICAL_BURST:
    "Very high number of transactions submitted within minutes.",
  VELOCITY_ELEVATED_FREQUENCY:
    "Unusually frequent transactions recorded over a short time window.",
  STATISTICAL_OUTLIER:
    "Transaction pattern stood out sharply compared with recent account history.",
};

const DETAILS_CACHE_KEY = "riskpulse_simulator_run_details_v1";

interface CachedRunDetails {
  detectionResult?: DetectionOutcomeLabel;
  suspiciousActivities: string[];
}

function readDetailsCache(): Record<string, CachedRunDetails> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(DETAILS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedRunDetails>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveDetailsCache(runId: string, details: CachedRunDetails): void {
  if (typeof window === "undefined") return;
  try {
    const current = readDetailsCache();
    current[runId] = details;
    window.sessionStorage.setItem(DETAILS_CACHE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function toRiskBand(score: number): SimpleRiskBand {
  if (score >= 60) return "High";
  if (score >= 30) return "Medium";
  return "Low";
}

function toPlainFinding(code: string): string {
  if (HUMAN_FINDING_BY_RULE[code]) {
    return HUMAN_FINDING_BY_RULE[code];
  }
  const readable = code
    .replace(/^(TX|CONTEXT|DEVICE|IP|LOCATION|VELOCITY|AMOUNT)_/, "")
    .replace(/_/g, " ")
    .toLowerCase();
  return `Unusual ${readable} activity observed during the simulation.`;
}

function deriveDetectionOutcome(
  peakRiskScore: number,
  alertsGenerated: number,
  stepStatuses?: string[],
): DetectionOutcomeLabel {
  const upperStatuses = (stepStatuses ?? []).map((s) => s.toUpperCase());
  if (upperStatuses.includes("BLOCKED") || peakRiskScore >= 85) {
    return "Blocked";
  }
  if (
    upperStatuses.includes("FLAGGED") ||
    alertsGenerated > 0 ||
    peakRiskScore >= 60
  ) {
    return "Flagged";
  }
  if (peakRiskScore >= 30) {
    return "Detected";
  }
  return "Not Detected";
}

function buildAlertSummary(
  alertsGenerated: number,
  detectionResult: DetectionOutcomeLabel,
): string {
  if (alertsGenerated === 0) {
    return "No high-priority alert was triggered during this run.";
  }
  if (alertsGenerated === 1) {
    return detectionResult === "Blocked"
      ? "1 high-priority alert was raised and the suspicious transfer was blocked."
      : "1 alert was raised for investigator review.";
  }
  return detectionResult === "Blocked"
    ? `${alertsGenerated} alerts were raised and high-risk activity was blocked.`
    : `${alertsGenerated} alerts were raised for investigator review.`;
}

interface BackendHistoricalRun {
  id: string;
  scenarioCode: SimulationScenarioCode;
  scenarioName: string;
  peakRiskScore: number;
  alertsGenerated: number;
  triggeredRules?: unknown;
  createdAt: string;
}

interface BackendExecutionStep {
  status: string;
  riskScore: number;
  alertGenerated: boolean;
  triggeredSignals?: Array<{
    code: string;
    points: number;
    description: string;
  }>;
}

interface BackendExecutionResponse {
  run: {
    id: string;
    scenarioCode: SimulationScenarioCode;
    scenarioName: string;
    peakRiskScore: number;
    alertsGenerated: number;
    createdAt: string;
  };
  steps: BackendExecutionStep[];
  summary: {
    triggeredRuleCodes?: string[];
  };
}

function normalizeScenarioName(
  code: string,
  fallbackName: string,
): string {
  return SCENARIO_DISPLAY_NAMES[code] ?? fallbackName;
}

function mapHistoricalRun(
  run: BackendHistoricalRun,
  cache: Record<string, CachedRunDetails>,
): SimulationRunRecord {
  const score = Math.round(run.peakRiskScore ?? 0);
  const alerts = run.alertsGenerated ?? 0;
  const cached = cache[run.id];

  const detectionResult =
    cached?.detectionResult ?? deriveDetectionOutcome(score, alerts);

  let suspiciousActivities = cached?.suspiciousActivities ?? [];
  if (suspiciousActivities.length === 0) {
    const rules = Array.isArray(run.triggeredRules)
      ? run.triggeredRules.filter((r): r is string => typeof r === "string")
      : [];
    suspiciousActivities = Array.from(new Set(rules.map(toPlainFinding)));
  }

  return {
    id: run.id,
    scenarioCode: run.scenarioCode,
    scenarioName: normalizeScenarioName(run.scenarioCode, run.scenarioName),
    createdAt: run.createdAt,
    detectionResult,
    riskScore: score,
    riskBand: toRiskBand(score),
    alertsGenerated: alerts,
    alertSummary: buildAlertSummary(alerts, detectionResult),
    suspiciousActivities,
  };
}

export async function fetchSimulationHistory(
  signal?: AbortSignal,
): Promise<SimulationRunRecord[]> {
  const res = await apiClient.get<{
    runs: BackendHistoricalRun[];
  }>("/simulator/scenarios", { timeoutMs: 20000, signal });

  const cache = readDetailsCache();
  return (res.data.runs ?? []).map((run) => mapHistoricalRun(run, cache));
}

function humanizeDescription(text: string): string {
  return text
    .replace(/\bSHARED_BENEFICIARY\b/g, "shared recipient")
    .replace(/\bSHARED_DEVICE\b/g, "shared device")
    .replace(/\bSHARED_IP\b/g, "shared network address")
    .replace(/\s+/g, " ")
    .trim();
}

export async function executeLiveSimulation(
  scenarioCode: SimulationScenarioCode,
): Promise<SimulationRunRecord> {
  const res = await apiClient.post<BackendExecutionResponse>(
    "/simulator/run",
    { scenarioCode },
    { timeoutMs: 90000 },
  );

  const { run, steps, summary } = res.data;
  const score = Math.round(run.peakRiskScore ?? 0);
  const alerts = run.alertsGenerated ?? 0;

  const detectionResult = deriveDetectionOutcome(
    score,
    alerts,
    (steps ?? []).map((s) => s.status),
  );

  // Extract clean plain-English descriptions from real triggered signals returned by backend
  const descriptions: string[] = [];
  const seen = new Set<string>();
  for (const step of steps ?? []) {
    for (const sig of step.triggeredSignals ?? []) {
      const raw = sig.description?.trim() || toPlainFinding(sig.code);
      const text = humanizeDescription(raw);
      if (text && !seen.has(text)) {
        seen.add(text);
        descriptions.push(text);
      }
    }
  }

  if (descriptions.length === 0 && Array.isArray(summary?.triggeredRuleCodes)) {
    for (const code of summary.triggeredRuleCodes) {
      const text = toPlainFinding(code);
      if (!seen.has(text)) {
        seen.add(text);
        descriptions.push(text);
      }
    }
  }

  saveDetailsCache(run.id, {
    detectionResult,
    suspiciousActivities: descriptions,
  });

  return {
    id: run.id,
    scenarioCode: run.scenarioCode,
    scenarioName: normalizeScenarioName(run.scenarioCode, run.scenarioName),
    createdAt: run.createdAt,
    detectionResult,
    riskScore: score,
    riskBand: toRiskBand(score),
    alertsGenerated: alerts,
    alertSummary: buildAlertSummary(alerts, detectionResult),
    suspiciousActivities: descriptions,
  };
}
