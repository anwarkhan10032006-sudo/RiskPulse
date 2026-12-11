import {
  AlertStatus,
  FraudAlert,
  Prisma,
  RiskAssessment,
  RiskLevel,
  TransactionStatus,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { analyzeCustomerBehaviour } from '../services/behaviour.service';
import { emitAlertCreated, emitAlertUpdated } from '../sockets/alert.socket';
import { ensureRiskEngineInitialized } from '../services/riskEngine.service';
import { ApiError } from '../utils/ApiError';
import { detectStatisticalAnomalies } from './anomaly.detector';
import {
  evaluateAmountSignal,
  evaluateContextualSignals,
  evaluateDeviceSignal,
  evaluateIpSignal,
  evaluateLocationSignal,
  evaluateRapidMovementAndBeneficiarySignals,
  evaluateSequenceAndCorrelationSignals,
  evaluateSplittingPatternSignal,
  evaluateTimeOfDaySignal,
  evaluateVelocitySignal,
  RiskEvaluationContext,
  RiskSignalResult,
} from './signals';
import {
  capRiskScore,
  classifyRiskLevel,
  MODEL_USED,
  MODEL_VERSION,
  RISK_THRESHOLDS,
} from './weights.config';

export interface RiskEvaluationOutcome {
  riskAssessment: RiskAssessment;
  alert: FraudAlert | null;
  riskScore: number;
  riskLevel: RiskLevel;
  recommendedTransactionStatus: TransactionStatus;
}

function buildReadableAlertCopy(
  triggeredSignals: RiskSignalResult[],
  transaction: {
    amount: number;
    currency: string;
    channel: string;
    location: string | null;
    country: string | null;
  },
  recommendedStatus: TransactionStatus
): { title: string; description: string } {
  const codes = new Set(triggeredSignals.map((s) => s.code));
  const actionVerb =
    recommendedStatus === TransactionStatus.BLOCKED ? 'Blocked' : 'Flagged';
  const amountLabel = `${transaction.currency} ${Math.round(transaction.amount).toLocaleString('en-IN')}`;
  const placeSuffix = transaction.location
    ? ` from ${transaction.location}${transaction.country ? `, ${transaction.country}` : ''}`
    : '';

  let title = `${actionVerb} High-Risk ${transaction.channel} Transfer`;
  if (codes.has('LOCATION_IMPOSSIBLE_TRAVEL') || codes.has('LOCATION_COUNTRY_MISMATCH')) {
    title = `${actionVerb} Overseas Transfer & Location Mismatch`;
  } else if (codes.has('TX_CROSS_ACCOUNT_CORRELATION')) {
    title = `${actionVerb} Transfer Linked to Shared Account Details`;
  } else if (codes.has('TX_RAPID_FUND_MOVEMENT')) {
    title = 'Rapid Outgoing Transfers Across Multiple Recipients';
  } else if (codes.has('TX_NEW_BENEFICIARY_RAPID_TRANSFER')) {
    title = `${actionVerb} Immediate Transfer to New Unverified Recipient`;
  } else if (codes.has('VELOCITY_CRITICAL_BURST') || codes.has('TX_SPLITTING_STRUCTURING')) {
    title = 'Rapid Burst of Repeated Transfers Detected';
  } else if (codes.has('DEVICE_UNTRUSTED_HIGH_VALUE')) {
    title = `${actionVerb} High-Value Transfer from Unrecognised Device`;
  } else if (codes.has('AMOUNT_EXTREME_DEVIATION') || codes.has('AMOUNT_HIGH_DEVIATION')) {
    title = `${actionVerb} Unusually Large ${transaction.channel} Transfer`;
  }

  const primaryReason =
    triggeredSignals[0]?.description
      ?.replace(/\bSHARED_BENEFICIARY\b/g, 'shared recipient')
      .replace(/\bSHARED_DEVICE\b/g, 'shared device')
      .replace(/\bSHARED_IP\b/g, 'shared network address')
      .trim() ?? 'Unusual activity deviated from the customer baseline.';

  const description = `${actionVerb} ${amountLabel} ${transaction.channel} transfer${placeSuffix}. ${primaryReason}`;
  return { title, description };
}

export async function evaluateTransactionRisk(
  transactionId: string
): Promise<RiskEvaluationOutcome> {
  const evalStartMs = Date.now();
  const [engineState, transaction] = await Promise.all([
    ensureRiskEngineInitialized().catch(() => null),
    prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        customer: {
          include: { profile: true },
        },
        beneficiary: true,
        device: {
          include: {
            signatures: {
              where: { isActive: true },
            },
          },
        },
      },
    }),
  ]);

  if (!transaction) {
    throw new ApiError(404, 'Transaction not found for risk evaluation');
  }

  const [
    recentTransactions,
    recentSessions,
    behaviourAnalysis,
    behaviourDurationEvents,
    sharedIpCustomersRaw,
    sharedDeviceCustomersRaw,
    sharedBeneficiaryCustomersRaw,
  ] = await Promise.all([
    prisma.transaction.findMany({
      where: { customerId: transaction.customerId },
      orderBy: { timestamp: 'desc' },
      take: 60,
    }),
    prisma.customerSession.findMany({
      where: { customerId: transaction.customerId },
      orderBy: { startedAt: 'desc' },
      take: 30,
    }),
    analyzeCustomerBehaviour(transaction.customerId),
    prisma.behaviourEvent.findMany({
      where: {
        customerId: transaction.customerId,
        durationMs: { not: null },
      },
      select: { durationMs: true, timestamp: true },
      orderBy: { timestamp: 'desc' },
      take: 100,
    }),
    transaction.ipAddress
      ? prisma.transaction.findMany({
          where: {
            ipAddress: transaction.ipAddress,
            customerId: { not: transaction.customerId },
          },
          select: {
            customer: {
              select: { id: true, externalId: true, fullName: true, riskLevel: true },
            },
          },
          take: 10,
        })
      : Promise.resolve([]),
    transaction.deviceId
      ? prisma.device.findMany({
          where: {
            id: transaction.deviceId,
            customerId: { not: transaction.customerId },
          },
          select: {
            customer: {
              select: { id: true, externalId: true, fullName: true, riskLevel: true },
            },
          },
          take: 10,
        })
      : Promise.resolve([]),
    transaction.beneficiary
      ? prisma.beneficiary.findMany({
          where: {
            accountNumber: transaction.beneficiary.accountNumber,
            customerId: { not: transaction.customerId },
          },
          select: {
            customer: {
              select: { id: true, externalId: true, fullName: true, riskLevel: true },
            },
          },
          take: 10,
        })
      : Promise.resolve([]),
  ]);

  const ctx: RiskEvaluationContext = {
    transaction,
    customer: transaction.customer,
    device: transaction.device,
    recentTransactions,
    recentSessions,
    behaviourAnalysis,
    crossAccountMatches: {
      sharedIpCustomers: sharedIpCustomersRaw.map((r) => r.customer),
      sharedDeviceCustomers: sharedDeviceCustomersRaw.map((r) => r.customer),
      sharedBeneficiaryCustomers: sharedBeneficiaryCustomersRaw.map((r) => r.customer),
    },
  };

  // Run isolated statistical anomaly detector
  const historicalCompletedTransactions = recentTransactions
    .filter(
      (t) =>
        t.id !== transaction.id && t.status === TransactionStatus.COMPLETED
    )
    .map((t) => ({ amount: t.amount, timestamp: t.timestamp }));

  const recentCutoff = new Date(transaction.timestamp.getTime() - 30 * 60_000);
  const recentBehaviourDurationsMs = behaviourDurationEvents
    .filter((e) => e.timestamp >= recentCutoff && e.durationMs !== null)
    .map((e) => e.durationMs as number);
  const historicalBehaviourDurationsMs = behaviourDurationEvents
    .filter((e) => e.timestamp < recentCutoff && e.durationMs !== null)
    .map((e) => e.durationMs as number);

  const anomalyResult = detectStatisticalAnomalies({
    currentAmount: transaction.amount,
    currentTimestamp: transaction.timestamp,
    historicalCompletedTransactions,
    recentBehaviourDurationsMs,
    historicalBehaviourDurationsMs,
  });

  const statisticalSignal: RiskSignalResult | null =
    anomalyResult.isAnomalous && anomalyResult.bonusPoints > 0
      ? {
          code: 'STATISTICAL_OUTLIER',
          category: 'STATISTICAL',
          points: anomalyResult.bonusPoints,
          maxPoints: anomalyResult.maxBonusPoints,
          description: anomalyResult.summary,
          evidence: {
            detectorVersion: anomalyResult.detectorVersion,
            disclaimer: anomalyResult.disclaimer,
            metrics: anomalyResult.metrics,
          },
        }
      : null;

  const candidateSignals: Array<RiskSignalResult | null> = [
    evaluateVelocitySignal(ctx),
    evaluateAmountSignal(ctx),
    evaluateDeviceSignal(ctx),
    evaluateIpSignal(ctx),
    evaluateLocationSignal(ctx),
    evaluateSplittingPatternSignal(ctx),
    ...evaluateRapidMovementAndBeneficiarySignals(ctx),
    evaluateTimeOfDaySignal(ctx),
    ...evaluateSequenceAndCorrelationSignals(ctx),
    ...evaluateContextualSignals(ctx),
    statisticalSignal,
  ];

  const ruleMap = new Map(
    (engineState?.rules ?? []).map((r) => [r.code, r])
  );
  const activeAlertThreshold =
    engineState?.config.alertThreshold ?? RISK_THRESHOLDS.ALERT_SCORE_THRESHOLD;
  const activeFlagThreshold =
    engineState?.config.flagThreshold ?? RISK_THRESHOLDS.FLAG_SCORE_THRESHOLD;
  const activeBlockThreshold =
    engineState?.config.blockThreshold ?? RISK_THRESHOLDS.BLOCK_SCORE_THRESHOLD;
  const activeModelUsed = engineState?.config.modelUsed ?? MODEL_USED;
  const activeModelVersion = engineState?.config.modelVersion ?? MODEL_VERSION;

  const txIso = transaction.timestamp.toISOString();
  const triggeredSignals = candidateSignals
    .filter((s): s is RiskSignalResult => {
      if (!s || s.points <= 0) return false;
      const ruleCfg = ruleMap.get(s.code);
      if (ruleCfg && !ruleCfg.enabled) return false;
      return true;
    })
    .map((s) => {
      const ruleCfg = ruleMap.get(s.code);
      const scaledPoints =
        ruleCfg && s.maxPoints > 0
          ? Math.max(1, Math.round((s.points / s.maxPoints) * ruleCfg.weight))
          : s.points;
      return {
        ...s,
        points: scaledPoints,
        ruleTriggered: ruleCfg?.name ?? s.ruleTriggered ?? `Rule: ${s.code.replace(/_/g, ' ')}`,
        timestamp: s.timestamp ?? txIso,
        recommendedAction:
          s.recommendedAction ??
          (scaledPoints >= 15
            ? 'Review supporting evidence, verify customer intent, and inspect linked accounts.'
            : 'Monitor customer session and correlate against adjacent activity.'),
      };
    });

  const rawScore = triggeredSignals.reduce((sum, s) => sum + s.points, 0);
  const riskScore = capRiskScore(rawScore);
  const riskLevel = classifyRiskLevel(riskScore);
  const evaluationDurationMs = Math.max(1, Date.now() - evalStartMs);

  const explanations =
    triggeredSignals.length > 0
      ? [
          `Risk score ${riskScore}/100 (${riskLevel}) is a probabilistic risk indicator based on ${triggeredSignals.length} triggered signal(s) under ${activeModelUsed} v${activeModelVersion}, not standalone proof of fraud.`,
          ...triggeredSignals.map(
            (s) => `[+${s.points} pts | ${s.category}] ${s.description}`
          ),
        ]
      : [
          `Risk score ${riskScore}/100 (${riskLevel}) indicates no anomalous signals were triggered for this transaction.`,
        ];

  const recommendedTransactionStatus: TransactionStatus =
    riskScore >= activeBlockThreshold
      ? TransactionStatus.BLOCKED
      : riskScore >= activeFlagThreshold
        ? TransactionStatus.FLAGGED
        : TransactionStatus.COMPLETED;

  const { riskAssessment, alert, wasDeduplicated } = await prisma.$transaction(async (tx) => {
    const assessment = await tx.riskAssessment.create({
      data: {
        customerId: transaction.customerId,
        transactionId: transaction.id,
        riskScore,
        riskLevel,
        triggeredSignals: triggeredSignals as unknown as Prisma.InputJsonValue,
        explanations: explanations as unknown as Prisma.InputJsonValue,
        modelUsed: activeModelUsed,
        modelVersion: activeModelVersion,
        evaluationDurationMs,
        supportingEventIds: behaviourAnalysis.supportingEventIds,
      },
    });

    for (const sig of triggeredSignals) {
      if (ruleMap.has(sig.code)) {
        await tx.riskRuleConfig.update({
          where: { code: sig.code },
          data: { hitCount: { increment: 1 } },
        });
      }
    }

    await tx.customer.update({
      where: { id: transaction.customerId },
      data: {
        riskScore,
        riskLevel,
        ...(riskScore >= activeFlagThreshold
          ? { isFlagged: true }
          : {}),
      },
    });

    let createdAlert: FraudAlert | null = null;
    let updatedExistingAlert = false;
    if (riskScore >= activeAlertThreshold) {
      const topSignalCode = triggeredSignals[0]?.code ?? 'MULTI_SIGNAL';
      const groupKey = `${transaction.customerId}:${riskLevel}:${topSignalCode}`;
      const readableCopy = buildReadableAlertCopy(
        triggeredSignals,
        transaction,
        recommendedTransactionStatus
      );

      const tenMinutesAgo = new Date(Date.now() - 10 * 60_000);
      const existingGroup = await tx.fraudAlert.findFirst({
        where: {
          groupKey,
          isSimulation: transaction.isSimulation,
          status: { in: [AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED] },
          createdAt: { gte: tenMinutesAgo },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (existingGroup) {
        createdAlert = await tx.fraudAlert.update({
          where: { id: existingGroup.id },
          data: {
            occurrenceCount: { increment: 1 },
            riskScore: Math.max(existingGroup.riskScore, riskScore),
            transactionId: transaction.id,
            riskAssessmentId: assessment.id,
            description: `${existingGroup.occurrenceCount + 1} similar high-risk transfers detected within 10 minutes — latest ${transaction.currency} ${Math.round(transaction.amount).toLocaleString('en-IN')} via ${transaction.channel}.`,
          },
        });
        updatedExistingAlert = true;
      } else {
        createdAlert = await tx.fraudAlert.create({
          data: {
            customerId: transaction.customerId,
            riskAssessmentId: assessment.id,
            transactionId: transaction.id,
            title: readableCopy.title,
            description: readableCopy.description,
            riskScore,
            riskLevel,
            status: AlertStatus.OPEN,
            groupKey,
            occurrenceCount: 1,
            isSimulation: transaction.isSimulation,
          },
        });
      }
    }

    return {
      riskAssessment: assessment,
      alert: createdAlert,
      wasDeduplicated: updatedExistingAlert,
    };
  });

  if (alert && !transaction.isSimulation) {
    if (wasDeduplicated) {
      emitAlertUpdated(alert);
    } else {
      emitAlertCreated(alert);
    }
  }

  return {
    riskAssessment,
    alert,
    riskScore,
    riskLevel,
    recommendedTransactionStatus,
  };
}
