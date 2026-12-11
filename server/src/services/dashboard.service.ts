import {
  AlertStatus,
  CaseStatus,
  RiskLevel,
  TransactionStatus,
} from '@prisma/client';
import { prisma } from '../config/prisma';

export async function getDashboardOverview() {
  const [
    totalCustomers,
    flaggedCustomers,
    totalTransactions,
    flaggedOrBlockedTransactions,
    openAlerts,
    criticalAlerts,
    openCases,
    avgRiskAgg,
  ] = await Promise.all([
    prisma.customer.count({ where: { isSimulation: false } }),
    prisma.customer.count({ where: { isSimulation: false, isFlagged: true } }),
    prisma.transaction.count({
      where: { isSimulation: false, customer: { isSimulation: false } },
    }),
    prisma.transaction.count({
      where: {
        isSimulation: false,
        customer: { isSimulation: false },
        status: { in: [TransactionStatus.FLAGGED, TransactionStatus.BLOCKED] },
      },
    }),
    prisma.fraudAlert.count({
      where: {
        isSimulation: false,
        customer: { isSimulation: false },
        status: {
          in: [
            AlertStatus.OPEN,
            AlertStatus.ACKNOWLEDGED,
            AlertStatus.INVESTIGATING,
          ],
        },
      },
    }),
    prisma.fraudAlert.count({
      where: {
        isSimulation: false,
        customer: { isSimulation: false },
        riskLevel: RiskLevel.CRITICAL,
        status: {
          in: [
            AlertStatus.OPEN,
            AlertStatus.ACKNOWLEDGED,
            AlertStatus.INVESTIGATING,
          ],
        },
      },
    }),
    prisma.investigationCase.count({
      where: {
        customer: { isSimulation: false },
        status: {
          in: [CaseStatus.OPEN, CaseStatus.IN_PROGRESS, CaseStatus.ESCALATED],
        },
      },
    }),
    prisma.customer.aggregate({
      where: { isSimulation: false },
      _avg: { riskScore: true },
    }),
  ]);

  return {
    totalCustomers,
    flaggedCustomers,
    totalTransactions,
    flaggedOrBlockedTransactions,
    openAlerts,
    criticalAlerts,
    openCases,
    averageRiskScore:
      Math.round((avgRiskAgg._avg.riskScore ?? 0) * 100) / 100,
  };
}

export async function getRiskDistribution() {
  const [customerGroups, assessmentGroups] = await Promise.all([
    prisma.customer.groupBy({
      by: ['riskLevel'],
      where: { isSimulation: false },
      _count: { _all: true },
    }),
    prisma.riskAssessment.groupBy({
      by: ['riskLevel'],
      where: { customer: { isSimulation: false } },
      _count: { _all: true },
    }),
  ]);

  const makeEmptyBuckets = (): Record<RiskLevel, number> => ({
    [RiskLevel.LOW]: 0,
    [RiskLevel.MEDIUM]: 0,
    [RiskLevel.HIGH]: 0,
    [RiskLevel.CRITICAL]: 0,
  });

  const customersByRiskLevel = makeEmptyBuckets();
  for (const row of customerGroups) {
    customersByRiskLevel[row.riskLevel] = row._count._all;
  }

  const assessmentsByRiskLevel = makeEmptyBuckets();
  for (const row of assessmentGroups) {
    assessmentsByRiskLevel[row.riskLevel] = row._count._all;
  }

  return {
    customers: customersByRiskLevel,
    assessments: assessmentsByRiskLevel,
  };
}

export async function getTransactionTrends(days = 7) {
  const safeDays = Math.max(1, Math.min(90, days));
  const now = new Date();
  const since = new Date(now.getTime() - safeDays * 24 * 60 * 60_000);
  const granularity = safeDays === 1 ? 'hourly' : 'daily';

  const transactions = await prisma.transaction.findMany({
    where: {
      isSimulation: false,
      customer: { isSimulation: false },
      timestamp: { gte: since },
    },
    select: {
      amount: true,
      status: true,
      timestamp: true,
    },
    orderBy: { timestamp: 'asc' },
  });

  const buckets = new Map<
    string,
    {
      bucket: string;
      totalCount: number;
      flaggedOrBlockedCount: number;
      totalAmount: number;
      flaggedOrBlockedAmount: number;
    }
  >();

  // Pre-populate time buckets so charts have continuous series
  if (granularity === 'daily') {
    for (let i = safeDays - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60_000);
      const key = d.toISOString().slice(0, 10);
      buckets.set(key, {
        bucket: key,
        totalCount: 0,
        flaggedOrBlockedCount: 0,
        totalAmount: 0,
        flaggedOrBlockedAmount: 0,
      });
    }
  } else {
    for (let i = 23; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 60 * 60_000);
      const key = d.toISOString().slice(0, 13) + ':00Z';
      buckets.set(key, {
        bucket: key,
        totalCount: 0,
        flaggedOrBlockedCount: 0,
        totalAmount: 0,
        flaggedOrBlockedAmount: 0,
      });
    }
  }

  for (const tx of transactions) {
    const key =
      granularity === 'daily'
        ? tx.timestamp.toISOString().slice(0, 10)
        : tx.timestamp.toISOString().slice(0, 13) + ':00Z';

    const entry = buckets.get(key) ?? {
      bucket: key,
      totalCount: 0,
      flaggedOrBlockedCount: 0,
      totalAmount: 0,
      flaggedOrBlockedAmount: 0,
    };

    entry.totalCount += 1;
    entry.totalAmount = Math.round((entry.totalAmount + tx.amount) * 100) / 100;

    if (
      tx.status === TransactionStatus.FLAGGED ||
      tx.status === TransactionStatus.BLOCKED
    ) {
      entry.flaggedOrBlockedCount += 1;
      entry.flaggedOrBlockedAmount =
        Math.round((entry.flaggedOrBlockedAmount + tx.amount) * 100) / 100;
    }

    buckets.set(key, entry);
  }

  return {
    days: safeDays,
    granularity,
    series: Array.from(buckets.values()),
  };
}

export async function getRecentAlerts() {
  return prisma.fraudAlert.findMany({
    where: {
      isSimulation: false,
      customer: { isSimulation: false },
    },
    include: {
      customer: {
        select: {
          id: true,
          externalId: true,
          fullName: true,
          email: true,
          riskLevel: true,
        },
      },
      transaction: {
        select: {
          id: true,
          amount: true,
          currency: true,
          channel: true,
          status: true,
          location: true,
          country: true,
          timestamp: true,
        },
      },
      riskAssessment: {
        select: {
          triggeredSignals: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });
}

export async function getRecentActivity() {
  return prisma.auditLog.findMany({
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
}
