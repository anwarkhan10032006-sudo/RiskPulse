import { AlertStatus, CaseStatus, RiskLevel } from '@prisma/client';
import { prisma } from '../config/prisma';

export async function getAdvancedAnalyticsOverview() {
  const [
    customers,
    assessments,
    alerts,
    cases,
    feedbackRows,
    relationshipsCount,
    networkSnapshotsCount,
  ] = await Promise.all([
    prisma.customer.findMany({
      where: { isSimulation: false },
      select: { id: true, riskScore: true, riskLevel: true, isFlagged: true },
    }),
    prisma.riskAssessment.findMany({
      where: { customer: { isSimulation: false } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
    prisma.fraudAlert.findMany({
      where: { isSimulation: false },
      select: { id: true, status: true, createdAt: true, updatedAt: true },
    }),
    prisma.investigationCase.findMany({
      select: { id: true, status: true, createdAt: true, updatedAt: true },
    }),
    prisma.investigatorFeedback.findMany({
      select: { isTruePositive: true },
    }),
    prisma.accountRelationship.count(),
    prisma.networkInvestigationHistory.count(),
  ]);

  // 1. Honest Ground-Truth Metrics from InvestigatorFeedback & Closed Cases
  const feedbackTp = feedbackRows.filter((f) => f.isTruePositive).length;
  const feedbackFp = feedbackRows.filter((f) => !f.isTruePositive).length;
  const closedConfirmed = cases.filter(
    (c) => c.status === CaseStatus.CLOSED_CONFIRMED_FRAUD
  ).length;
  const closedCleared = cases.filter(
    (c) => c.status === CaseStatus.CLOSED_FALSE_POSITIVE
  ).length;

  const tp = feedbackTp + closedConfirmed;
  const fp = feedbackFp + closedCleared;
  const totalLabeled = tp + fp;

  const precision =
    totalLabeled > 0 ? Math.round((tp / totalLabeled) * 1000) / 1000 : null;
  const falsePositiveRate =
    totalLabeled > 0 ? Math.round((fp / totalLabeled) * 1000) / 1000 : null;

  // Recall requires false-negative ground-truth labels (missed fraud not alerted) which cannot
  // be observed automatically without external chargeback/missed-fraud labels.
  const recall = null;

  // 2. Detection latency (only from assessments with recorded evaluationDurationMs)
  const latencySamples = assessments
    .map((a) => a.evaluationDurationMs)
    .filter((v): v is number => typeof v === 'number' && v >= 0)
    .sort((a, b) => a - b);

  const avgLatencyMs =
    latencySamples.length > 0
      ? Math.round(
          latencySamples.reduce((s, v) => s + v, 0) / latencySamples.length
        )
      : null;
  const p95LatencyMs =
    latencySamples.length > 0
      ? latencySamples[Math.min(latencySamples.length - 1, Math.floor(latencySamples.length * 0.95))]
      : null;

  // 3. Risk Score Distribution across monitored customers
  const scoreBuckets = {
    LOW: customers.filter((c) => c.riskLevel === RiskLevel.LOW).length,
    MEDIUM: customers.filter((c) => c.riskLevel === RiskLevel.MEDIUM).length,
    HIGH: customers.filter((c) => c.riskLevel === RiskLevel.HIGH).length,
    CRITICAL: customers.filter((c) => c.riskLevel === RiskLevel.CRITICAL).length,
  };

  // 4. Fraud Pattern Frequency from triggeredSignals
  const patternFrequencyMap = new Map<string, number>();
  for (const a of assessments) {
    if (Array.isArray(a.triggeredSignals)) {
      for (const sig of a.triggeredSignals) {
        if (
          sig &&
          typeof sig === 'object' &&
          'code' in sig &&
          typeof sig.code === 'string'
        ) {
          patternFrequencyMap.set(
            sig.code,
            (patternFrequencyMap.get(sig.code) ?? 0) + 1
          );
        }
      }
    }
  }
  const patternFrequency = Array.from(patternFrequencyMap.entries())
    .map(([patternCode, count]) => ({ patternCode, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  // 5. Alert Resolution Rate & Investigator Resolution Time
  const resolvedAlerts = alerts.filter(
    (a) =>
      a.status === AlertStatus.RESOLVED || a.status === AlertStatus.FALSE_POSITIVE
  );
  const alertResolutionRate =
    alerts.length > 0
      ? Math.round((resolvedAlerts.length / alerts.length) * 1000) / 10
      : null;

  const closedCases = cases.filter(
    (c) =>
      c.status === CaseStatus.CLOSED_CONFIRMED_FRAUD ||
      c.status === CaseStatus.CLOSED_FALSE_POSITIVE
  );
  const avgResolutionHours =
    closedCases.length > 0
      ? Math.round(
          (closedCases.reduce(
            (sum, c) =>
              sum + Math.max(0, c.updatedAt.getTime() - c.createdAt.getTime()),
            0
          ) /
            closedCases.length /
            3_600_000) *
            100
        ) / 100
      : null;

  // 6. Model Drift Indicators (compare recent half vs prior half of assessments)
  const half = Math.floor(assessments.length / 2);
  let driftDelta: number | null = null;
  let recentMeanScore: number | null = null;
  let baselineMeanScore: number | null = null;

  if (assessments.length >= 4) {
    const recentHalf = assessments.slice(0, half);
    const olderHalf = assessments.slice(half);
    recentMeanScore =
      Math.round(
        (recentHalf.reduce((s, a) => s + a.riskScore, 0) / recentHalf.length) *
          100
      ) / 100;
    baselineMeanScore =
      Math.round(
        (olderHalf.reduce((s, a) => s + a.riskScore, 0) / olderHalf.length) *
          100
      ) / 100;
    driftDelta = Math.round((recentMeanScore - baselineMeanScore) * 100) / 100;
  }

  return {
    groundTruthMetrics: {
      labeledSamples: totalLabeled,
      truePositives: tp,
      falsePositives: fp,
      precision,
      falsePositiveRate,
      recall,
      recallNote:
        'Recall cannot be computed automatically because true missed-fraud (false negative) labels require external chargeback/victim confirmations.',
      precisionNote:
        totalLabeled > 0
          ? `Derived strictly from ${totalLabeled} investigator feedback & closed case verdict(s).`
          : 'No labeled investigator feedback or closed case verdicts recorded yet — precision and FPR cannot yet be calculated.',
    },
    operationalMetrics: {
      totalCustomers: customers.length,
      flaggedCustomers: customers.filter((c) => c.isFlagged).length,
      totalAlerts: alerts.length,
      resolvedAlerts: resolvedAlerts.length,
      alertResolutionRatePct: alertResolutionRate,
      avgCaseResolutionHours: avgResolutionHours,
      avgDetectionLatencyMs: avgLatencyMs,
      p95DetectionLatencyMs: p95LatencyMs,
      latencySampleCount: latencySamples.length,
      storedRelationshipEdges: relationshipsCount,
      networkSnapshotsArchived: networkSnapshotsCount,
    },
    scoreDistribution: scoreBuckets,
    patternFrequency,
    modelDrift: {
      sampleCount: assessments.length,
      recentMeanScore,
      baselineMeanScore,
      driftDelta,
      status:
        driftDelta === null
          ? 'INSUFFICIENT_HISTORY'
          : Math.abs(driftDelta) >= 15
            ? 'ELEVATED_SHIFT'
            : 'STABLE',
    },
  };
}
