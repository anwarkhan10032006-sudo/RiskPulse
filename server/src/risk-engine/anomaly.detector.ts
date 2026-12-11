// ============================================================================
// Isolated Statistical Anomaly Detection Module
// Pure statistical computation (zero Prisma/HTTP coupling) so an ML model can
// replace or augment this interface later without changing controllers/routes.
// ============================================================================

export interface AnomalyDetectionInput {
  currentAmount: number;
  currentTimestamp: Date;
  historicalCompletedTransactions: Array<{
    amount: number;
    timestamp: Date;
  }>;
  recentBehaviourDurationsMs: number[];
  historicalBehaviourDurationsMs: number[];
}

export interface StatisticalMetricDetail {
  evaluated: boolean;
  zScore: number | null;
  mean: number | null;
  stdDev: number | null;
  observed: number | null;
  burstRatio?: number | null;
  isOutlier: boolean;
}

export interface AnomalyDetectionResult {
  detectorVersion: 'STATISTICAL_ZSCORE_V1';
  isAnomalous: boolean;
  bonusPoints: number;
  maxBonusPoints: number;
  summary: string;
  disclaimer: string;
  metrics: {
    amount: StatisticalMetricDetail;
    interTransactionInterval: StatisticalMetricDetail;
    behaviourDuration: StatisticalMetricDetail;
  };
}

const MAX_STATISTICAL_BONUS_POINTS = 15;
const MIN_SAMPLE_SIZE = 3;

function computeMeanAndStdDev(values: number[]): {
  mean: number;
  stdDev: number;
} {
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return {
    mean,
    stdDev: Math.sqrt(variance),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function detectStatisticalAnomalies(
  input: AnomalyDetectionInput
): AnomalyDetectionResult {
  let bonusPoints = 0;
  const triggeredReasons: string[] = [];

  // 1. Amount Z-score against historical completed transactions (>= 3 samples)
  let amountMetric: StatisticalMetricDetail = {
    evaluated: false,
    zScore: null,
    mean: null,
    stdDev: null,
    observed: input.currentAmount,
    isOutlier: false,
  };

  if (input.historicalCompletedTransactions.length >= MIN_SAMPLE_SIZE) {
    const amounts = input.historicalCompletedTransactions.map((t) => t.amount);
    const { mean, stdDev } = computeMeanAndStdDev(amounts);
    const effectiveStd = stdDev > 0 ? stdDev : Math.max(mean * 0.1, 1);
    const zScore = (input.currentAmount - mean) / effectiveStd;
    const isOutlier = zScore >= 2.5;

    amountMetric = {
      evaluated: true,
      zScore: round2(zScore),
      mean: round2(mean),
      stdDev: round2(stdDev),
      observed: round2(input.currentAmount),
      isOutlier,
    };

    if (zScore >= 3.5) {
      bonusPoints += 8;
      triggeredReasons.push(`amount Z-score ${round2(zScore)}`);
    } else if (isOutlier) {
      bonusPoints += 5;
      triggeredReasons.push(`amount Z-score ${round2(zScore)}`);
    }
  }

  // 2. Inter-transaction time interval Z-score & burst ratio
  let intervalMetric: StatisticalMetricDetail = {
    evaluated: false,
    zScore: null,
    mean: null,
    stdDev: null,
    observed: null,
    burstRatio: null,
    isOutlier: false,
  };

  if (input.historicalCompletedTransactions.length >= MIN_SAMPLE_SIZE) {
    const sorted = [...input.historicalCompletedTransactions].sort(
      (a, b) => a.timestamp.getTime() - b.timestamp.getTime()
    );
    const intervalsSec: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const diffSec = Math.max(
        0,
        (sorted[i].timestamp.getTime() - sorted[i - 1].timestamp.getTime()) /
          1000
      );
      intervalsSec.push(diffSec);
    }

    const lastTx = sorted[sorted.length - 1];
    const currentIntervalSec = Math.max(
      0,
      (input.currentTimestamp.getTime() - lastTx.timestamp.getTime()) / 1000
    );

    if (intervalsSec.length >= 2) {
      const { mean, stdDev } = computeMeanAndStdDev(intervalsSec);
      const effectiveStd = stdDev > 0 ? stdDev : Math.max(mean * 0.1, 1);
      // Negative Z-score means much faster than usual; burstRatio > 1 means shorter gap than average
      const zScore = (currentIntervalSec - mean) / effectiveStd;
      const burstRatio =
        mean > 0 ? mean / Math.max(currentIntervalSec, 1) : null;
      const isOutlier =
        (zScore <= -2.0 && currentIntervalSec < 120) ||
        (burstRatio !== null && burstRatio >= 5 && currentIntervalSec < 120);

      intervalMetric = {
        evaluated: true,
        zScore: round2(zScore),
        mean: round2(mean),
        stdDev: round2(stdDev),
        observed: round2(currentIntervalSec),
        burstRatio: burstRatio !== null ? round2(burstRatio) : null,
        isOutlier,
      };

      if (isOutlier) {
        bonusPoints += 5;
        triggeredReasons.push(
          `inter-transaction interval burst (${round2(currentIntervalSec)}s vs avg ${round2(mean)}s)`
        );
      }
    }
  }

  // 3. Recent behavioural event duration Z-score
  let behaviourMetric: StatisticalMetricDetail = {
    evaluated: false,
    zScore: null,
    mean: null,
    stdDev: null,
    observed: null,
    isOutlier: false,
  };

  if (
    input.historicalBehaviourDurationsMs.length >= MIN_SAMPLE_SIZE &&
    input.recentBehaviourDurationsMs.length >= 1
  ) {
    const { mean, stdDev } = computeMeanAndStdDev(
      input.historicalBehaviourDurationsMs
    );
    const recentMean =
      input.recentBehaviourDurationsMs.reduce((acc, v) => acc + v, 0) /
      input.recentBehaviourDurationsMs.length;
    const effectiveStd = stdDev > 0 ? stdDev : Math.max(mean * 0.1, 1);
    const zScore = (recentMean - mean) / effectiveStd;
    const isOutlier = Math.abs(zScore) >= 2.5;

    behaviourMetric = {
      evaluated: true,
      zScore: round2(zScore),
      mean: round2(mean),
      stdDev: round2(stdDev),
      observed: round2(recentMean),
      isOutlier,
    };

    if (isOutlier) {
      bonusPoints += 5;
      triggeredReasons.push(`behaviour duration Z-score ${round2(zScore)}`);
    }
  }

  const cappedBonus = Math.min(MAX_STATISTICAL_BONUS_POINTS, bonusPoints);
  const isAnomalous = cappedBonus > 0;

  return {
    detectorVersion: 'STATISTICAL_ZSCORE_V1',
    isAnomalous,
    bonusPoints: cappedBonus,
    maxBonusPoints: MAX_STATISTICAL_BONUS_POINTS,
    summary: isAnomalous
      ? `Statistical outlier detected (${triggeredReasons.join('; ')}). This is a statistical anomaly indicator, not a trained ML fraud classifier.`
      : 'No statistical outliers detected against customer historical distributions.',
    disclaimer:
      'Statistical Z-score outlier indicator only — not a trained machine learning fraud classifier or proof of fraud.',
    metrics: {
      amount: amountMetric,
      interTransactionInterval: intervalMetric,
      behaviourDuration: behaviourMetric,
    },
  };
}
