import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';
import {
  IngestBehaviourEventsInput,
  SingleBehaviourEventInput,
} from '../validators/behaviour.validator';

export interface BehaviouralDeviationIndicator {
  code: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  description: string;
  evidence: Record<string, unknown>;
}

export interface BehaviourAnalysisResult {
  customerId: string;
  totalEventsAnalyzed: number;
  hasBaseline: boolean;
  baseline: {
    eventCount: number;
    avgDurationMs: number | null;
    eventsPerMinute: number | null;
    actionCategoryDistribution: Record<string, number>;
  };
  recentWindow: {
    windowType: 'LATEST_SESSION' | 'RECENT_30_MIN';
    sessionId: string | null;
    eventCount: number;
    avgDurationMs: number | null;
    eventsPerMinute: number | null;
    actionCategoryDistribution: Record<string, number>;
  };
  deviationDetected: boolean;
  indicators: BehaviouralDeviationIndicator[];
  supportingEventIds: string[];
}

function normalizeEvents(
  input: IngestBehaviourEventsInput
): SingleBehaviourEventInput[] {
  if (Array.isArray(input)) return input;
  if ('events' in input) return input.events;
  return [input];
}

export async function ingestBehaviourEvents(input: IngestBehaviourEventsInput) {
  const events = normalizeEvents(input);

  const uniqueCustomerIds = Array.from(
    new Set(events.map((e) => e.customerId))
  );
  const existingCustomers = await prisma.customer.findMany({
    where: { id: { in: uniqueCustomerIds } },
    select: { id: true },
  });

  if (existingCustomers.length !== uniqueCustomerIds.length) {
    const found = new Set(existingCustomers.map((c) => c.id));
    const missing = uniqueCustomerIds.filter((id) => !found.has(id));
    throw new ApiError(404, `Customer(s) not found: ${missing.join(', ')}`);
  }

  const created = await prisma.$transaction(
    events.map((event) =>
      prisma.behaviourEvent.create({
        data: {
          customerId: event.customerId,
          sessionId: event.sessionId ?? null,
          deviceId: event.deviceId ?? null,
          eventType: event.eventType,
          actionCategory: event.actionCategory,
          durationMs: event.durationMs ?? null,
          metadata:
            event.metadata !== undefined
              ? (event.metadata as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          timestamp: event.timestamp ?? new Date(),
        },
      })
    )
  );

  return {
    ingestedCount: created.length,
    events: created,
  };
}

export async function getCustomerBehaviourEvents(
  customerId: string,
  limit = 50
) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  return prisma.behaviourEvent.findMany({
    where: { customerId },
    orderBy: { timestamp: 'desc' },
    take: limit,
  });
}

function computeStats(
  events: Array<{
    durationMs: number | null;
    actionCategory: string;
    timestamp: Date;
  }>
) {
  const durations = events
    .map((e) => e.durationMs)
    .filter((d): d is number => typeof d === 'number' && d >= 0);

  const avgDurationMs =
    durations.length > 0
      ? Math.round(
          (durations.reduce((sum, v) => sum + v, 0) / durations.length) * 100
        ) / 100
      : null;

  const distribution: Record<string, number> = {};
  for (const e of events) {
    distribution[e.actionCategory] = (distribution[e.actionCategory] ?? 0) + 1;
  }
  const normalizedDistribution: Record<string, number> = {};
  for (const [cat, count] of Object.entries(distribution)) {
    normalizedDistribution[cat] =
      Math.round((count / Math.max(events.length, 1)) * 1000) / 1000;
  }

  let eventsPerMinute: number | null = null;
  if (events.length >= 2) {
    const timestamps = events.map((e) => e.timestamp.getTime());
    const spanMs = Math.max(...timestamps) - Math.min(...timestamps);
    const spanMinutes = Math.max(spanMs / 60_000, 0.25); // floor at 15s to prevent div-by-zero blowup
    eventsPerMinute = Math.round((events.length / spanMinutes) * 100) / 100;
  }

  return {
    eventCount: events.length,
    avgDurationMs,
    eventsPerMinute,
    actionCategoryDistribution: normalizedDistribution,
  };
}

export async function analyzeCustomerBehaviour(
  customerId: string
): Promise<BehaviourAnalysisResult> {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const allEvents = await prisma.behaviourEvent.findMany({
    where: { customerId },
    orderBy: { timestamp: 'desc' },
    take: 300,
  });

  if (allEvents.length === 0) {
    return {
      customerId,
      totalEventsAnalyzed: 0,
      hasBaseline: false,
      baseline: {
        eventCount: 0,
        avgDurationMs: null,
        eventsPerMinute: null,
        actionCategoryDistribution: {},
      },
      recentWindow: {
        windowType: 'RECENT_30_MIN',
        sessionId: null,
        eventCount: 0,
        avgDurationMs: null,
        eventsPerMinute: null,
        actionCategoryDistribution: {},
      },
      deviationDetected: false,
      indicators: [],
      supportingEventIds: [],
    };
  }

  const latestEvent = allEvents[0];
  let windowType: 'LATEST_SESSION' | 'RECENT_30_MIN' = 'RECENT_30_MIN';
  let recentSessionId: string | null = null;
  let recentEvents: typeof allEvents = [];
  let baselineEvents: typeof allEvents = [];

  if (latestEvent.sessionId) {
    windowType = 'LATEST_SESSION';
    recentSessionId = latestEvent.sessionId;
    recentEvents = allEvents.filter(
      (e) => e.sessionId === latestEvent.sessionId
    );
    baselineEvents = allEvents.filter(
      (e) => e.sessionId !== latestEvent.sessionId
    );
  } else {
    const cutoff = new Date(latestEvent.timestamp.getTime() - 30 * 60_000);
    recentEvents = allEvents.filter((e) => e.timestamp >= cutoff);
    baselineEvents = allEvents.filter((e) => e.timestamp < cutoff);
  }

  const baselineStats = computeStats(baselineEvents);
  const recentStats = computeStats(recentEvents);
  const hasBaseline = baselineEvents.length >= 3;
  const indicators: BehaviouralDeviationIndicator[] = [];

  // 1. Duration shift vs historical baseline (>2.5x slower or >2.5x faster)
  if (
    hasBaseline &&
    baselineStats.avgDurationMs !== null &&
    baselineStats.avgDurationMs > 0 &&
    recentStats.avgDurationMs !== null &&
    recentStats.avgDurationMs > 0
  ) {
    const ratio = recentStats.avgDurationMs / baselineStats.avgDurationMs;
    if (ratio >= 2.5 || ratio <= 0.4) {
      indicators.push({
        code: 'BEHAVIOUR_DURATION_SHIFT',
        severity: ratio >= 4 || ratio <= 0.25 ? 'HIGH' : 'MEDIUM',
        description:
          ratio >= 2.5
            ? `Recent action duration (${recentStats.avgDurationMs}ms) is ${ratio.toFixed(1)}x slower than customer's historical baseline (${baselineStats.avgDurationMs}ms), which may indicate unfamiliar navigation.`
            : `Recent action duration (${recentStats.avgDurationMs}ms) is ${(1 / ratio).toFixed(1)}x faster than customer's historical baseline (${baselineStats.avgDurationMs}ms), which may indicate scripted or automated interaction.`,
        evidence: {
          recentAvgDurationMs: recentStats.avgDurationMs,
          baselineAvgDurationMs: baselineStats.avgDurationMs,
          ratio: Math.round(ratio * 100) / 100,
        },
      });
    }
  }

  // 2. Rapid automation cadence check (ultra-fast durations or high event rate)
  const ultraFastEvents = recentEvents.filter(
    (e) => typeof e.durationMs === 'number' && e.durationMs > 0 && e.durationMs < 150
  );
  if (
    ultraFastEvents.length >= 3 ||
    (recentStats.eventsPerMinute !== null && recentStats.eventsPerMinute >= 20)
  ) {
    indicators.push({
      code: 'BEHAVIOUR_RAPID_AUTOMATION_CADENCE',
      severity: 'HIGH',
      description:
        'Unusually rapid interaction cadence detected in the recent behavioural window (risk indicator for possible automation or scripted activity, not proof of fraud).',
      evidence: {
        ultraFastEventCount: ultraFastEvents.length,
        recentEventsPerMinute: recentStats.eventsPerMinute,
        baselineEventsPerMinute: baselineStats.eventsPerMinute,
      },
    });
  } else if (
    hasBaseline &&
    baselineStats.eventsPerMinute !== null &&
    baselineStats.eventsPerMinute > 0 &&
    recentStats.eventsPerMinute !== null &&
    recentStats.eventsPerMinute / baselineStats.eventsPerMinute >= 2.5
  ) {
    const rateRatio =
      recentStats.eventsPerMinute / baselineStats.eventsPerMinute;
    indicators.push({
      code: 'BEHAVIOUR_EVENT_RATE_SPIKE',
      severity: 'MEDIUM',
      description: `Recent event rate (${recentStats.eventsPerMinute}/min) is ${rateRatio.toFixed(1)}x higher than historical baseline (${baselineStats.eventsPerMinute}/min).`,
      evidence: {
        recentEventsPerMinute: recentStats.eventsPerMinute,
        baselineEventsPerMinute: baselineStats.eventsPerMinute,
        ratio: Math.round(rateRatio * 100) / 100,
      },
    });
  }

  // 3. Unusual action category not seen in baseline
  if (hasBaseline) {
    const baselineCategories = new Set(
      Object.keys(baselineStats.actionCategoryDistribution)
    );
    const unseenCategories = Object.keys(
      recentStats.actionCategoryDistribution
    ).filter((cat) => !baselineCategories.has(cat));

    if (unseenCategories.length > 0 && recentEvents.length >= 2) {
      indicators.push({
        code: 'BEHAVIOUR_UNUSUAL_ACTION_CATEGORY',
        severity: 'LOW',
        description: `Recent window includes action categories rarely or never seen in customer's baseline: ${unseenCategories.join(', ')}.`,
        evidence: {
          unseenCategories,
          recentDistribution: recentStats.actionCategoryDistribution,
          baselineDistribution: baselineStats.actionCategoryDistribution,
        },
      });
    }
  }

  return {
    customerId,
    totalEventsAnalyzed: allEvents.length,
    hasBaseline,
    baseline: baselineStats,
    recentWindow: {
      windowType,
      sessionId: recentSessionId,
      ...recentStats,
    },
    deviationDetected: indicators.length > 0,
    indicators,
    supportingEventIds: recentEvents.slice(0, 15).map((e) => e.id),
  };
}
