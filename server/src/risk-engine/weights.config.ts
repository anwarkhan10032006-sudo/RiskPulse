import { RiskLevel } from '@prisma/client';

export const RISK_WEIGHTS = {
  VELOCITY_MAX: 40,
  AMOUNT_MAX: 20,
  DEVICE_MAX: 15,
  IP_NETWORK_MAX: 15,
  LOCATION_MAX: 10,
  BEHAVIOUR_DEVIATION_MAX: 10,
  RECENT_PROFILE_CHANGE_MAX: 10,
  STATISTICAL_ANOMALY_MAX: 15,
} as const;

export const RISK_THRESHOLDS = {
  VELOCITY_10M_HIGH: 3,
  VELOCITY_10M_CRITICAL: 5,
  VELOCITY_1H_HIGH: 6,
  VELOCITY_1H_CRITICAL: 10,
  HIGH_VALUE_MULTIPLIER: 3,
  EXTREME_VALUE_MULTIPLIER: 5,
  HIGH_VALUE_ABSOLUTE_INR: 50_000,
  IMPOSSIBLE_TRAVEL_SPEED_KMH: 900,
  PROFILE_CHANGE_WINDOW_HOURS: 24,
  ALERT_SCORE_THRESHOLD: 60,
  FLAG_SCORE_THRESHOLD: 60,
  BLOCK_SCORE_THRESHOLD: 85,
} as const;

export const MODEL_USED = 'RULE_ENGINE_V1';

export function capRiskScore(rawScore: number): number {
  return Math.max(0, Math.min(100, Math.round(rawScore)));
}

export function classifyRiskLevel(score: number): RiskLevel {
  if (score >= 80) return RiskLevel.CRITICAL;
  if (score >= 60) return RiskLevel.HIGH;
  if (score >= 30) return RiskLevel.MEDIUM;
  return RiskLevel.LOW;
}
