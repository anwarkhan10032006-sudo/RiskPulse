import { prisma } from '../config/prisma';
import {
  MODEL_USED,
  MODEL_VERSION,
  RISK_THRESHOLDS,
  RISK_WEIGHTS,
} from '../risk-engine/weights.config';
import { ApiError } from '../utils/ApiError';

export interface DefaultRuleSeed {
  code: string;
  name: string;
  category: string;
  description: string;
  weight: number;
  threshold: number;
}

export const DEFAULT_RISK_RULES: DefaultRuleSeed[] = [
  {
    code: 'VELOCITY_CRITICAL_BURST',
    name: 'Critical Transaction Velocity Burst',
    category: 'VELOCITY',
    description: 'High-frequency transfers within 10m or 1h rolling window.',
    weight: RISK_WEIGHTS.VELOCITY_MAX,
    threshold: RISK_THRESHOLDS.VELOCITY_10M_CRITICAL,
  },
  {
    code: 'VELOCITY_ELEVATED_FREQUENCY',
    name: 'Elevated Transaction Velocity',
    category: 'VELOCITY',
    description: 'Elevated transaction frequency above normal baseline cadence.',
    weight: 30,
    threshold: RISK_THRESHOLDS.VELOCITY_10M_HIGH,
  },
  {
    code: 'AMOUNT_EXTREME_DEVIATION',
    name: 'Extreme Amount Deviation (>=5x Baseline)',
    category: 'AMOUNT',
    description: 'Transaction amount exceeds 5x customer average amount.',
    weight: RISK_WEIGHTS.AMOUNT_MAX,
    threshold: RISK_THRESHOLDS.EXTREME_VALUE_MULTIPLIER,
  },
  {
    code: 'AMOUNT_HIGH_DEVIATION',
    name: 'High Amount Deviation (>=3x Baseline)',
    category: 'AMOUNT',
    description: 'Transaction amount exceeds 3x customer average amount.',
    weight: 14,
    threshold: RISK_THRESHOLDS.HIGH_VALUE_MULTIPLIER,
  },
  {
    code: 'DEVICE_UNTRUSTED_HIGH_VALUE',
    name: 'Untrusted Device High-Value Transfer',
    category: 'DEVICE',
    description: 'High-value transfer executed from a non-trusted device.',
    weight: RISK_WEIGHTS.DEVICE_MAX,
    threshold: RISK_THRESHOLDS.HIGH_VALUE_ABSOLUTE_INR,
  },
  {
    code: 'IP_NEW_UNSEEN_ADDRESS',
    name: 'Unseen Network IP Address',
    category: 'IP_NETWORK',
    description: 'IP address never previously seen in customer history.',
    weight: RISK_WEIGHTS.IP_NETWORK_MAX,
    threshold: 1,
  },
  {
    code: 'LOCATION_IMPOSSIBLE_TRAVEL',
    name: 'Impossible Travel Velocity (Haversine)',
    category: 'LOCATION',
    description: 'Sequential geographic locations requiring >900 km/h speed.',
    weight: RISK_WEIGHTS.LOCATION_MAX,
    threshold: RISK_THRESHOLDS.IMPOSSIBLE_TRAVEL_SPEED_KMH,
  },
  {
    code: 'CONTEXT_BEHAVIOURAL_DEVIATION',
    name: 'Behavioural Telemetry Deviation',
    category: 'BEHAVIOUR',
    description: 'Session timing, cadence, or interaction drift above baseline.',
    weight: RISK_WEIGHTS.BEHAVIOUR_DEVIATION_MAX,
    threshold: 1,
  },
  {
    code: 'CONTEXT_RECENT_PROFILE_CHANGE',
    name: 'Recent Profile / Account Change',
    category: 'PROFILE_CHANGE',
    description: 'Sensitive profile edit occurred within 24h before transfer.',
    weight: RISK_WEIGHTS.RECENT_PROFILE_CHANGE_MAX,
    threshold: RISK_THRESHOLDS.PROFILE_CHANGE_WINDOW_HOURS,
  },
  {
    code: 'TX_SPLITTING_STRUCTURING',
    name: 'Transaction Splitting / Structuring',
    category: 'SPLITTING',
    description: 'Multiple sub-threshold transfers within 2h crossing threshold.',
    weight: RISK_WEIGHTS.SPLITTING_PATTERN_MAX,
    threshold: RISK_THRESHOLDS.SPLITTING_WINDOW_MINUTES,
  },
  {
    code: 'TX_NEW_BENEFICIARY_RAPID_TRANSFER',
    name: 'New Beneficiary Rapid Transfer',
    category: 'BENEFICIARY',
    description: 'Material transfer sent within 24h of adding beneficiary.',
    weight: RISK_WEIGHTS.NEW_BENEFICIARY_MAX,
    threshold: RISK_THRESHOLDS.NEW_BENEFICIARY_WINDOW_HOURS,
  },
  {
    code: 'TX_RAPID_FUND_MOVEMENT',
    name: 'Rapid Multi-Beneficiary Dispersion',
    category: 'RAPID_MOVEMENT',
    description: 'Rapid outgoing transfers across multiple beneficiaries within 30m.',
    weight: RISK_WEIGHTS.RAPID_MOVEMENT_MAX,
    threshold: RISK_THRESHOLDS.RAPID_DISPERSION_WINDOW_MINUTES,
  },
  {
    code: 'TX_UNUSUAL_TIME_OF_DAY',
    name: 'Time-of-Day Baseline Deviation',
    category: 'TIME_OF_DAY',
    description: 'Transfer hour falls >=4h outside customer established hours.',
    weight: RISK_WEIGHTS.TIME_OF_DAY_MAX,
    threshold: 4,
  },
  {
    code: 'TX_SEQUENCE_PROBE_ESCALATION',
    name: 'Micro-Probe Followed by High-Value Sweep',
    category: 'SEQUENCE',
    description: 'Low-value probe followed within 60m by >=10x sweep transfer.',
    weight: RISK_WEIGHTS.SEQUENCE_PATTERN_MAX,
    threshold: 10,
  },
  {
    code: 'TX_CROSS_ACCOUNT_CORRELATION',
    name: 'Cross-Account High-Risk Infrastructure Overlap',
    category: 'CROSS_ACCOUNT',
    description: 'Shared device, IP, or beneficiary linked to high-risk accounts.',
    weight: RISK_WEIGHTS.CROSS_ACCOUNT_CORR_MAX,
    threshold: 1,
  },
  {
    code: 'STATISTICAL_OUTLIER',
    name: 'Statistical Z-Score Outlier Detector',
    category: 'STATISTICAL',
    description: 'Multi-feature statistical Z-score anomaly across amount/cadence.',
    weight: RISK_WEIGHTS.STATISTICAL_ANOMALY_MAX,
    threshold: 2.5,
  },
];

export const FRAUD_PATTERN_LIBRARY = [
  {
    id: 'PAT-ATO-01',
    name: 'Account Takeover Sequence',
    signals: ['IP_NEW_UNSEEN_ADDRESS', 'DEVICE_UNTRUSTED_HIGH_VALUE', 'CONTEXT_RECENT_PROFILE_CHANGE', 'TX_NEW_BENEFICIARY_RAPID_TRANSFER'],
    description: 'New device/IP login paired with profile modification, immediate payee addition, and rapid outbound sweep.',
  },
  {
    id: 'PAT-MULE-02',
    name: 'Pass-Through Mule Chain',
    signals: ['TX_RAPID_FUND_MOVEMENT', 'TX_CROSS_ACCOUNT_CORRELATION', 'VELOCITY_CRITICAL_BURST'],
    description: 'Multiple incoming/shared-beneficiary transfers rapidly dispersed across connected intermediary accounts.',
  },
  {
    id: 'PAT-STRUCT-03',
    name: 'Threshold-Avoidance Splitting',
    signals: ['TX_SPLITTING_STRUCTURING', 'VELOCITY_ELEVATED_FREQUENCY'],
    description: 'Burst of sub-threshold transfers designed to aggregate above normal customer limits.',
  },
  {
    id: 'PAT-PROBE-04',
    name: 'Micro-Probe Verification Attack',
    signals: ['TX_SEQUENCE_PROBE_ESCALATION', 'TX_UNUSUAL_TIME_OF_DAY'],
    description: 'Small test transfer verifying rail/credentials immediately before large automated sweep.',
  },
];

export async function ensureRiskEngineInitialized() {
  const [config, existingRules] = await Promise.all([
    prisma.riskEngineConfig.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        modelUsed: MODEL_USED,
        modelVersion: MODEL_VERSION,
        alertThreshold: RISK_THRESHOLDS.ALERT_SCORE_THRESHOLD,
        flagThreshold: RISK_THRESHOLDS.FLAG_SCORE_THRESHOLD,
        blockThreshold: RISK_THRESHOLDS.BLOCK_SCORE_THRESHOLD,
      },
    }),
    prisma.riskRuleConfig.findMany({ orderBy: { category: 'asc' } }),
  ]);

  if (existingRules.length === 0) {
    await prisma.riskRuleConfig.createMany({
      data: DEFAULT_RISK_RULES.map((r) => ({
        ...r,
        enabled: true,
        version: config.modelVersion,
      })),
      skipDuplicates: true,
    });
  }

  const rules = await prisma.riskRuleConfig.findMany({
    orderBy: [{ category: 'asc' }, { code: 'asc' }],
  });

  return { config, rules };
}

export async function getRiskEngineSnapshot() {
  const { config, rules } = await ensureRiskEngineInitialized();

  const [recentAssessments, feedbackRows] = await Promise.all([
    prisma.riskAssessment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        customer: { select: { id: true, externalId: true, fullName: true } },
      },
    }),
    prisma.investigatorFeedback.findMany({
      select: { isTruePositive: true },
    }),
  ]);

  const tp = feedbackRows.filter((f) => f.isTruePositive).length;
  const fp = feedbackRows.filter((f) => !f.isTruePositive).length;
  const totalLabeled = tp + fp;

  return {
    config,
    rules,
    patternLibrary: FRAUD_PATTERN_LIBRARY,
    recentExecutions: recentAssessments.map((a) => ({
      id: a.id,
      customerId: a.customerId,
      customerName: a.customer.fullName,
      transactionId: a.transactionId,
      riskScore: a.riskScore,
      riskLevel: a.riskLevel,
      modelUsed: a.modelUsed,
      modelVersion: a.modelVersion,
      evaluationDurationMs: a.evaluationDurationMs,
      signalCount: Array.isArray(a.triggeredSignals) ? a.triggeredSignals.length : 0,
      createdAt: a.createdAt.toISOString(),
    })),
    performanceMetrics: {
      labeledFeedbackCount: totalLabeled,
      truePositives: tp,
      falsePositives: fp,
      precision:
        totalLabeled > 0 ? Math.round((tp / totalLabeled) * 1000) / 1000 : null,
      falsePositiveRate:
        totalLabeled > 0 ? Math.round((fp / totalLabeled) * 1000) / 1000 : null,
      sufficiencyNote:
        totalLabeled > 0
          ? `Computed from ${totalLabeled} verified investigator feedback label(s).`
          : 'No labeled investigator feedback recorded yet — precision and FPR cannot yet be calculated.',
    },
  };
}

export async function updateRiskRule(
  code: string,
  input: { enabled?: boolean; weight?: number; threshold?: number },
  actorUserId: string,
  ipAddress?: string
) {
  await ensureRiskEngineInitialized();

  const existing = await prisma.riskRuleConfig.findUnique({ where: { code } });
  if (!existing) {
    throw new ApiError(404, `Risk rule "${code}" not found`);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.riskRuleConfig.update({
      where: { code },
      data: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.weight !== undefined ? { weight: input.weight } : {}),
        ...(input.threshold !== undefined ? { threshold: input.threshold } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'RISK_RULE_UPDATED',
        entityType: 'RiskRuleConfig',
        entityId: updated.id,
        details: {
          code,
          before: {
            enabled: existing.enabled,
            weight: existing.weight,
            threshold: existing.threshold,
          },
          after: {
            enabled: updated.enabled,
            weight: updated.weight,
            threshold: updated.threshold,
          },
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}

export async function updateRiskThresholds(
  input: {
    alertThreshold?: number;
    flagThreshold?: number;
    blockThreshold?: number;
    modelVersion?: string;
  },
  actorUserId: string,
  ipAddress?: string
) {
  await ensureRiskEngineInitialized();
  const current = await prisma.riskEngineConfig.findUniqueOrThrow({
    where: { id: 'default' },
  });

  const nextAlert = input.alertThreshold ?? current.alertThreshold;
  const nextFlag = input.flagThreshold ?? current.flagThreshold;
  const nextBlock = input.blockThreshold ?? current.blockThreshold;

  if (nextBlock < nextFlag) {
    throw new ApiError(400, 'blockThreshold must be >= flagThreshold');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.riskEngineConfig.update({
      where: { id: 'default' },
      data: {
        alertThreshold: nextAlert,
        flagThreshold: nextFlag,
        blockThreshold: nextBlock,
        ...(input.modelVersion ? { modelVersion: input.modelVersion } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'RISK_THRESHOLDS_UPDATED',
        entityType: 'RiskEngineConfig',
        entityId: updated.id,
        details: {
          before: current,
          after: updated,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}
