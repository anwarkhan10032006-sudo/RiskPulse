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
import { emitAlertCreated } from '../sockets/alert.socket';
import { ApiError } from '../utils/ApiError';
import { detectStatisticalAnomalies } from './anomaly.detector';
import {
  evaluateAmountSignal,
  evaluateContextualSignals,
  evaluateDeviceSignal,
  evaluateIpSignal,
  evaluateLocationSignal,
  evaluateVelocitySignal,
  RiskEvaluationContext,
  RiskSignalResult,
} from './signals';
import {
  capRiskScore,
  classifyRiskLevel,
  MODEL_USED,
  RISK_THRESHOLDS,
} from './weights.config';

export interface RiskEvaluationOutcome {
  riskAssessment: RiskAssessment;
  alert: FraudAlert | null;
  riskScore: number;
  riskLevel: RiskLevel;
  recommendedTransactionStatus: TransactionStatus;
}

export async function evaluateTransactionRisk(
  transactionId: string
): Promise<RiskEvaluationOutcome> {
  const transaction = await prisma.transaction.findUnique({
    where: { id: transactionId },
    include: {
      customer: {
        include: { profile: true },
      },
      device: {
        include: {
          signatures: {
            where: { isActive: true },
          },
        },
      },
    },
  });

  if (!transaction) {
    throw new ApiError(404, 'Transaction not found for risk evaluation');
  }

  const [
    recentTransactions,
    recentSessions,
    behaviourAnalysis,
    behaviourDurationEvents,
  ] = await Promise.all([
    prisma.transaction.findMany({
      where: { customerId: transaction.customerId },
      orderBy: { timestamp: 'desc' },
      take: 50,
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
  ]);

  const ctx: RiskEvaluationContext = {
    transaction,
    customer: transaction.customer,
    device: transaction.device,
    recentTransactions,
    recentSessions,
    behaviourAnalysis,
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
    ...evaluateContextualSignals(ctx),
    statisticalSignal,
  ];

  const triggeredSignals = candidateSignals.filter(
    (s): s is RiskSignalResult => s !== null && s.points > 0
  );

  const rawScore = triggeredSignals.reduce((sum, s) => sum + s.points, 0);
  const riskScore = capRiskScore(rawScore);
  const riskLevel = classifyRiskLevel(riskScore);

  const explanations =
    triggeredSignals.length > 0
      ? [
          `Risk score ${riskScore}/100 (${riskLevel}) is a probabilistic risk indicator based on ${triggeredSignals.length} triggered signal(s), not standalone proof of fraud.`,
          ...triggeredSignals.map(
            (s) => `[+${s.points} pts | ${s.category}] ${s.description}`
          ),
        ]
      : [
          `Risk score ${riskScore}/100 (${riskLevel}) indicates no anomalous signals were triggered for this transaction.`,
        ];

  const recommendedTransactionStatus: TransactionStatus =
    riskScore >= RISK_THRESHOLDS.BLOCK_SCORE_THRESHOLD
      ? TransactionStatus.BLOCKED
      : riskScore >= RISK_THRESHOLDS.FLAG_SCORE_THRESHOLD
        ? TransactionStatus.FLAGGED
        : TransactionStatus.COMPLETED;

  const { riskAssessment, alert } = await prisma.$transaction(async (tx) => {
    const assessment = await tx.riskAssessment.create({
      data: {
        customerId: transaction.customerId,
        transactionId: transaction.id,
        riskScore,
        riskLevel,
        triggeredSignals: triggeredSignals as unknown as Prisma.InputJsonValue,
        explanations: explanations as unknown as Prisma.InputJsonValue,
        modelUsed: MODEL_USED,
        supportingEventIds: behaviourAnalysis.supportingEventIds,
      },
    });

    await tx.customer.update({
      where: { id: transaction.customerId },
      data: {
        riskScore,
        riskLevel,
        ...(riskScore >= RISK_THRESHOLDS.FLAG_SCORE_THRESHOLD
          ? { isFlagged: true }
          : {}),
      },
    });

    let createdAlert: FraudAlert | null = null;
    if (riskScore >= RISK_THRESHOLDS.ALERT_SCORE_THRESHOLD) {
      const topSignalSummary = triggeredSignals
        .slice(0, 3)
        .map((s) => s.code)
        .join(', ');

      createdAlert = await tx.fraudAlert.create({
        data: {
          customerId: transaction.customerId,
          riskAssessmentId: assessment.id,
          transactionId: transaction.id,
          title: `${riskLevel} Risk Transaction Indicator (${riskScore}/100)`,
          description: `Elevated risk indicator triggered for ${transaction.currency} ${transaction.amount} ${transaction.channel} transaction. Signals: ${topSignalSummary}. Review required to confirm whether activity is legitimate.`,
          riskScore,
          riskLevel,
          status: AlertStatus.OPEN,
        },
      });
    }

    return { riskAssessment: assessment, alert: createdAlert };
  });

  if (alert) {
    emitAlertCreated(alert);
  }

  return {
    riskAssessment,
    alert,
    riskScore,
    riskLevel,
    recommendedTransactionStatus,
  };
}
