import {
  Customer,
  CustomerProfile,
  CustomerSession,
  Device,
  DeviceSignature,
  Transaction,
} from '@prisma/client';
import { BehaviourAnalysisResult } from '../services/behaviour.service';
import { RISK_THRESHOLDS, RISK_WEIGHTS } from './weights.config';

export interface RiskSignalResult {
  code: string;
  category:
    | 'VELOCITY'
    | 'AMOUNT'
    | 'DEVICE'
    | 'IP_NETWORK'
    | 'LOCATION'
    | 'BEHAVIOUR'
    | 'PROFILE_CHANGE'
    | 'STATISTICAL';
  points: number;
  maxPoints: number;
  description: string;
  evidence: Record<string, unknown>;
}

export interface RiskEvaluationContext {
  transaction: Transaction;
  customer: Customer & { profile: CustomerProfile | null };
  device: (Device & { signatures: DeviceSignature[] }) | null;
  recentTransactions: Transaction[];
  recentSessions: CustomerSession[];
  behaviourAnalysis: BehaviourAnalysisResult;
}

export function calculateHaversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function evaluateVelocitySignal(
  ctx: RiskEvaluationContext
): RiskSignalResult | null {
  const txTime = ctx.transaction.timestamp.getTime();
  const tenMinAgo = txTime - 10 * 60_000;
  const oneHourAgo = txTime - 60 * 60_000;

  // Include current transaction in counts
  const priorIn10Min = ctx.recentTransactions.filter(
    (t) =>
      t.id !== ctx.transaction.id &&
      t.timestamp.getTime() >= tenMinAgo &&
      t.timestamp.getTime() <= txTime
  ).length;
  const priorIn1Hour = ctx.recentTransactions.filter(
    (t) =>
      t.id !== ctx.transaction.id &&
      t.timestamp.getTime() >= oneHourAgo &&
      t.timestamp.getTime() <= txTime
  ).length;

  const count10Min = priorIn10Min + 1;
  const count1Hour = priorIn1Hour + 1;

  if (
    count10Min >= RISK_THRESHOLDS.VELOCITY_10M_CRITICAL ||
    count1Hour >= RISK_THRESHOLDS.VELOCITY_1H_CRITICAL
  ) {
    return {
      code: 'VELOCITY_CRITICAL_BURST',
      category: 'VELOCITY',
      points: RISK_WEIGHTS.VELOCITY_MAX,
      maxPoints: RISK_WEIGHTS.VELOCITY_MAX,
      description: `High-frequency transaction burst detected (${count10Min} in 10 min, ${count1Hour} in 1 hour).`,
      evidence: { count10Min, count1Hour },
    };
  }

  if (
    count10Min >= RISK_THRESHOLDS.VELOCITY_10M_HIGH ||
    count1Hour >= RISK_THRESHOLDS.VELOCITY_1H_HIGH
  ) {
    return {
      code: 'VELOCITY_ELEVATED_FREQUENCY',
      category: 'VELOCITY',
      points: 30,
      maxPoints: RISK_WEIGHTS.VELOCITY_MAX,
      description: `Elevated transaction velocity detected (${count10Min} in 10 min, ${count1Hour} in 1 hour).`,
      evidence: { count10Min, count1Hour },
    };
  }

  return null;
}

export function evaluateAmountSignal(
  ctx: RiskEvaluationContext
): RiskSignalResult | null {
  const amount = ctx.transaction.amount;
  const avgTx = ctx.customer.profile?.averageTransactionAmount ?? 0;
  const monthlyVol = ctx.customer.profile?.expectedMonthlyVolume ?? 0;

  if (avgTx > 0) {
    const ratio = amount / avgTx;
    if (ratio >= RISK_THRESHOLDS.EXTREME_VALUE_MULTIPLIER) {
      return {
        code: 'AMOUNT_EXTREME_DEVIATION',
        category: 'AMOUNT',
        points: RISK_WEIGHTS.AMOUNT_MAX,
        maxPoints: RISK_WEIGHTS.AMOUNT_MAX,
        description: `Transaction amount (${ctx.transaction.currency} ${amount}) is ${ratio.toFixed(1)}x the customer's average transaction amount (${avgTx}).`,
        evidence: {
          amount,
          averageTransactionAmount: avgTx,
          ratio: Math.round(ratio * 100) / 100,
        },
      };
    }

    if (ratio >= RISK_THRESHOLDS.HIGH_VALUE_MULTIPLIER) {
      return {
        code: 'AMOUNT_HIGH_DEVIATION',
        category: 'AMOUNT',
        points: 14,
        maxPoints: RISK_WEIGHTS.AMOUNT_MAX,
        description: `Transaction amount (${ctx.transaction.currency} ${amount}) is ${ratio.toFixed(1)}x the customer's average transaction amount (${avgTx}).`,
        evidence: {
          amount,
          averageTransactionAmount: avgTx,
          ratio: Math.round(ratio * 100) / 100,
        },
      };
    }
  }

  if (monthlyVol > 0 && amount >= monthlyVol * 0.5) {
    return {
      code: 'AMOUNT_EXCEEDS_HALF_MONTHLY_VOLUME',
      category: 'AMOUNT',
      points: 16,
      maxPoints: RISK_WEIGHTS.AMOUNT_MAX,
      description: `Single transaction (${ctx.transaction.currency} ${amount}) represents ${Math.round((amount / monthlyVol) * 100)}% of expected monthly volume (${monthlyVol}).`,
      evidence: { amount, expectedMonthlyVolume: monthlyVol },
    };
  }

  return null;
}

export function evaluateDeviceSignal(
  ctx: RiskEvaluationContext
): RiskSignalResult | null {
  const avgTx = ctx.customer.profile?.averageTransactionAmount ?? 0;
  const isHighValue =
    ctx.transaction.amount >= RISK_THRESHOLDS.HIGH_VALUE_ABSOLUTE_INR ||
    (avgTx > 0 && ctx.transaction.amount >= avgTx * RISK_THRESHOLDS.HIGH_VALUE_MULTIPLIER);

  if (!ctx.device) {
    const points = isHighValue ? RISK_WEIGHTS.DEVICE_MAX : 5;
    return {
      code: 'DEVICE_UNREGISTERED',
      category: 'DEVICE',
      points,
      maxPoints: RISK_WEIGHTS.DEVICE_MAX,
      description: isHighValue
        ? 'High-value transaction submitted without a registered customer device.'
        : 'Transaction submitted without a registered device reference.',
      evidence: { deviceId: ctx.transaction.deviceId, isHighValue },
    };
  }

  const hasActiveSignature = ctx.device.signatures.some((s) => s.isActive);

  if (!ctx.device.isTrusted && isHighValue) {
    return {
      code: 'DEVICE_UNTRUSTED_HIGH_VALUE',
      category: 'DEVICE',
      points: RISK_WEIGHTS.DEVICE_MAX,
      maxPoints: RISK_WEIGHTS.DEVICE_MAX,
      description:
        'High-value transfer initiated from an untrusted device.',
      evidence: {
        deviceId: ctx.device.id,
        isTrusted: ctx.device.isTrusted,
        hasActiveSignature,
        isHighValue,
      },
    };
  }

  if (!ctx.device.isTrusted) {
    return {
      code: 'DEVICE_UNTRUSTED',
      category: 'DEVICE',
      points: 8,
      maxPoints: RISK_WEIGHTS.DEVICE_MAX,
      description: 'Transaction initiated from a device not yet marked as trusted.',
      evidence: { deviceId: ctx.device.id, isTrusted: false },
    };
  }

  if (isHighValue && !hasActiveSignature) {
    return {
      code: 'DEVICE_MISSING_VERIFIED_SIGNATURE',
      category: 'DEVICE',
      points: 10,
      maxPoints: RISK_WEIGHTS.DEVICE_MAX,
      description:
        'High-value transaction initiated from a device without an active public-key signature.',
      evidence: { deviceId: ctx.device.id, hasActiveSignature: false },
    };
  }

  return null;
}

export function evaluateIpSignal(
  ctx: RiskEvaluationContext
): RiskSignalResult | null {
  const currentIp = ctx.transaction.ipAddress?.trim();
  if (!currentIp) return null;

  const knownIps = new Set<string>();
  for (const tx of ctx.recentTransactions) {
    if (tx.id !== ctx.transaction.id && tx.ipAddress) {
      knownIps.add(tx.ipAddress.trim());
    }
  }
  for (const session of ctx.recentSessions) {
    if (session.ipAddress) {
      knownIps.add(session.ipAddress.trim());
    }
  }

  // Do not penalize the customer's very first observed IP when no history exists
  if (knownIps.size === 0) {
    return null;
  }

  if (!knownIps.has(currentIp)) {
    return {
      code: 'IP_NEW_UNSEEN_ADDRESS',
      category: 'IP_NETWORK',
      points: RISK_WEIGHTS.IP_NETWORK_MAX,
      maxPoints: RISK_WEIGHTS.IP_NETWORK_MAX,
      description: `Transaction originated from a previously unseen IP address (${currentIp}).`,
      evidence: {
        ipAddress: currentIp,
        knownIpCount: knownIps.size,
      },
    };
  }

  return null;
}

export function evaluateLocationSignal(
  ctx: RiskEvaluationContext
): RiskSignalResult | null {
  const tx = ctx.transaction;
  const priorTransactions = ctx.recentTransactions
    .filter((t) => t.id !== tx.id)
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

  // 1. Impossible travel check via Haversine if lat/lon provided on current & prior tx
  if (tx.latitude !== null && tx.longitude !== null) {
    const prevWithCoords = priorTransactions.find(
      (t) => t.latitude !== null && t.longitude !== null
    );
    if (
      prevWithCoords &&
      prevWithCoords.latitude !== null &&
      prevWithCoords.longitude !== null
    ) {
      const distanceKm = calculateHaversineKm(
        prevWithCoords.latitude,
        prevWithCoords.longitude,
        tx.latitude,
        tx.longitude
      );
      const elapsedHours = Math.max(
        (tx.timestamp.getTime() - prevWithCoords.timestamp.getTime()) /
          3_600_000,
        0.01
      );
      const requiredSpeedKmh = distanceKm / elapsedHours;

      if (
        distanceKm > 100 &&
        requiredSpeedKmh > RISK_THRESHOLDS.IMPOSSIBLE_TRAVEL_SPEED_KMH
      ) {
        return {
          code: 'LOCATION_IMPOSSIBLE_TRAVEL',
          category: 'LOCATION',
          points: RISK_WEIGHTS.LOCATION_MAX,
          maxPoints: RISK_WEIGHTS.LOCATION_MAX,
          description: `Geo-velocity anomaly: ${Math.round(distanceKm)} km between consecutive transactions in ${(elapsedHours * 60).toFixed(1)} min (~${Math.round(requiredSpeedKmh)} km/h).`,
          evidence: {
            distanceKm: Math.round(distanceKm),
            elapsedMinutes: Math.round(elapsedHours * 60 * 10) / 10,
            requiredSpeedKmh: Math.round(requiredSpeedKmh),
            previousTransactionId: prevWithCoords.id,
          },
        };
      }
    }
  }

  // 2. Country mismatch vs profile country or previous transaction country
  const currentCountry = tx.country?.trim().toLowerCase();
  if (currentCountry) {
    const profileCountry = ctx.customer.profile?.country?.trim().toLowerCase();
    const prevCountry = priorTransactions
      .find((t) => t.country)
      ?.country?.trim()
      .toLowerCase();

    if (profileCountry && currentCountry !== profileCountry) {
      return {
        code: 'LOCATION_COUNTRY_MISMATCH_PROFILE',
        category: 'LOCATION',
        points: RISK_WEIGHTS.LOCATION_MAX,
        maxPoints: RISK_WEIGHTS.LOCATION_MAX,
        description: `Transaction country (${tx.country}) differs from customer's registered profile country (${ctx.customer.profile?.country}).`,
        evidence: {
          transactionCountry: tx.country,
          profileCountry: ctx.customer.profile?.country,
        },
      };
    }

    if (prevCountry && currentCountry !== prevCountry) {
      return {
        code: 'LOCATION_COUNTRY_CHANGE',
        category: 'LOCATION',
        points: 8,
        maxPoints: RISK_WEIGHTS.LOCATION_MAX,
        description: `Transaction country (${tx.country}) differs from the customer's previous transaction country.`,
        evidence: {
          transactionCountry: tx.country,
          previousCountry: prevCountry,
        },
      };
    }
  }

  return null;
}

export function evaluateContextualSignals(
  ctx: RiskEvaluationContext
): RiskSignalResult[] {
  const results: RiskSignalResult[] = [];

  // 1. Recent behavioural deviation indicator
  if (ctx.behaviourAnalysis.deviationDetected) {
    const hasHigh = ctx.behaviourAnalysis.indicators.some(
      (i) => i.severity === 'HIGH'
    );
    const points = hasHigh ? RISK_WEIGHTS.BEHAVIOUR_DEVIATION_MAX : 6;
    results.push({
      code: 'CONTEXT_BEHAVIOURAL_DEVIATION',
      category: 'BEHAVIOUR',
      points,
      maxPoints: RISK_WEIGHTS.BEHAVIOUR_DEVIATION_MAX,
      description: `Recent behavioural baseline deviation detected (${ctx.behaviourAnalysis.indicators.map((i) => i.code).join(', ')}).`,
      evidence: {
        indicatorCount: ctx.behaviourAnalysis.indicators.length,
        indicators: ctx.behaviourAnalysis.indicators.map((i) => i.code),
      },
    });
  }

  // 2. Recent profile / beneficiary change within 24 hours
  const lastChange = ctx.customer.profile?.lastProfileChangeAt;
  if (lastChange) {
    const hoursSinceChange =
      (ctx.transaction.timestamp.getTime() - lastChange.getTime()) / 3_600_000;
    if (
      hoursSinceChange >= 0 &&
      hoursSinceChange <= RISK_THRESHOLDS.PROFILE_CHANGE_WINDOW_HOURS
    ) {
      results.push({
        code: 'CONTEXT_RECENT_PROFILE_CHANGE',
        category: 'PROFILE_CHANGE',
        points: RISK_WEIGHTS.RECENT_PROFILE_CHANGE_MAX,
        maxPoints: RISK_WEIGHTS.RECENT_PROFILE_CHANGE_MAX,
        description: `Customer profile or beneficiary details were modified ${hoursSinceChange.toFixed(1)} hour(s) before this transaction.`,
        evidence: {
          lastProfileChangeAt: lastChange.toISOString(),
          hoursSinceChange: Math.round(hoursSinceChange * 10) / 10,
        },
      });
    }
  }

  return results;
}
