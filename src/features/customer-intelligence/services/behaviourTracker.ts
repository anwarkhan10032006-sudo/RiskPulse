import type {
  BehaviouralBaselineSummary,
  BehaviouralEventType,
  SanitizedBehaviourEvent,
} from "@/features/customer-intelligence/types";
import type { CustomerSummary, RiskIndicator } from "@/types/risk";

const SENSITIVE_KEY_PATTERN =
  /password|passcode|pin|secret|token|keystroke|typed|char|input|text|message|private|ssn|card|cvv|email|phone/i;

/**
 * Strips any sensitive or free-text fields from interaction metadata.
 * Only structural, non-content telemetry is permitted.
 */
export function sanitizeBehaviourMetadata(
  raw: Record<string, unknown> = {},
): Record<string, string | number | boolean> {
  const safe: Record<string, string | number | boolean> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      safe[key] = value;
    } else if (typeof value === "boolean") {
      safe[key] = value;
    } else if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 64 || trimmed.includes("@")) {
        safe[key] = "[REDACTED_STRUCTURAL]";
      } else {
        safe[key] = trimmed;
      }
    }
  }

  return safe;
}

export function createSanitizedBehaviourEvent(params: {
  customerId: string;
  sessionId: string;
  eventType: BehaviouralEventType;
  targetSection: string;
  durationMs?: number;
  metadata?: Record<string, unknown>;
}): SanitizedBehaviourEvent {
  return {
    id: `beh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    customerId: params.customerId,
    sessionId: params.sessionId,
    eventType: params.eventType,
    timestamp: new Date().toISOString(),
    targetSection: params.targetSection,
    durationMs: params.durationMs,
    metadataSummary: sanitizeBehaviourMetadata(params.metadata),
  };
}

export function seedBehaviourBaselineForCustomer(
  customer: CustomerSummary,
): {
  baselineAvgFormSeconds: number;
  baselineSessionFrequency24h: number;
  baselineProfileModsPerSession: number;
  sessionCount30d: number;
  initialEvents: SanitizedBehaviourEvent[];
} {
  const hasBehaviouralRisk = (customer.indicators ?? []).some(
    (ind) => ind.category === "behavioural",
  );

  const initialEvents: SanitizedBehaviourEvent[] = (customer.activities ?? []).map(
    (act, idx) => ({
      id: `beh-seed-${customer.id}-${idx}`,
      customerId: customer.id,
      sessionId: `sess-hist-${customer.id}`,
      eventType:
        act.eventType === "LOGIN_SUCCESS"
          ? "SESSION_START"
          : "SECTION_NAVIGATION",
      timestamp: act.timestamp,
      targetSection: act.eventType,
      metadataSummary: sanitizeBehaviourMetadata({
        flagged: act.flagged,
        seededFromCustomerSummary: true,
      }),
    }),
  );

  return {
    baselineAvgFormSeconds: 38,
    baselineSessionFrequency24h: hasBehaviouralRisk ? 1.4 : 1.8,
    baselineProfileModsPerSession: 0.3,
    sessionCount30d: hasBehaviouralRisk ? 19 : 24,
    initialEvents,
  };
}

export function analyzeBehaviouralDrift(params: {
  customerId: string;
  events: readonly SanitizedBehaviourEvent[];
  baselineAvgFormSeconds: number;
  baselineSessionFrequency24h: number;
  baselineProfileModsPerSession: number;
  sessionCount30d: number;
  currentSessionFrequency24h: number;
}): BehaviouralBaselineSummary {
  const {
    customerId,
    events,
    baselineAvgFormSeconds,
    baselineSessionFrequency24h,
    baselineProfileModsPerSession,
    sessionCount30d,
    currentSessionFrequency24h,
  } = params;

  const onboardingEvents = events.filter(
    (e) => e.eventType === "ONBOARDING_SUBMITTED" && typeof e.durationMs === "number",
  );
  const latestFormMs = onboardingEvents[0]?.durationMs;
  const currentFormSeconds =
    typeof latestFormMs === "number"
      ? Number((latestFormMs / 1000).toFixed(1))
      : baselineAvgFormSeconds;

  const currentProfileModsInSession = events.filter(
    (e) => e.eventType === "PROFILE_MODIFIED",
  ).length;

  const rapidBurstCount = events.filter(
    (e) => e.eventType === "RAPID_ACTION_BURST",
  ).length;

  const anomalyIndicators: RiskIndicator[] = [];
  let driftScore = 0;

  if (
    typeof latestFormMs === "number" &&
    currentFormSeconds < baselineAvgFormSeconds * 0.35
  ) {
    driftScore += 28;
    anomalyIndicators.push({
      id: "beh-drift-speed",
      label: "Unusual Interaction Timing",
      category: "behavioural",
      severity: "high",
      description: `Form completed in ${currentFormSeconds}s vs. ${baselineAvgFormSeconds}s customer baseline.`,
      weight: 28,
    });
  }

  if (currentProfileModsInSession >= 2) {
    driftScore += 32;
    anomalyIndicators.push({
      id: "beh-drift-profile-mods",
      label: "Rapid Repeated Profile Modifications",
      category: "behavioural",
      severity: currentProfileModsInSession >= 3 ? "critical" : "high",
      description: `Observed ${currentProfileModsInSession} profile changes in the active session (baseline ${baselineProfileModsPerSession}/session).`,
      weight: 32,
    });
  }

  if (
    currentSessionFrequency24h >=
    Math.max(4, baselineSessionFrequency24h * 2.5)
  ) {
    driftScore += 22;
    anomalyIndicators.push({
      id: "beh-drift-session-freq",
      label: "Elevated 24h Session Frequency",
      category: "behavioural",
      severity: "medium",
      description: `${currentSessionFrequency24h} sessions in 24h compared to ${baselineSessionFrequency24h} baseline.`,
      weight: 22,
    });
  }

  if (rapidBurstCount > 0) {
    driftScore += 24;
    anomalyIndicators.push({
      id: "beh-drift-sequence",
      label: "Unusual Activity Sequence",
      category: "behavioural",
      severity: "high",
      description:
        "Observed rapid high-risk navigation/modification sequence bypassing standard verification steps.",
      weight: 24,
    });
  }

  return {
    customerId,
    baselineAvgFormSeconds,
    currentFormSeconds,
    baselineSessionFrequency24h,
    currentSessionFrequency24h,
    baselineProfileModsPerSession,
    currentProfileModsInSession,
    sessionCount30d,
    driftDetected: anomalyIndicators.length > 0,
    driftScore: Math.min(100, driftScore),
    anomalyIndicators,
    timeline: [...events].slice(0, 25),
    lastAnalyzedAt: new Date().toISOString(),
    isSynthetic: true,
  };
}
