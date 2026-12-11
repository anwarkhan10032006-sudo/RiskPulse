import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

const DEFAULT_RETENTION_POLICIES = [
  {
    category: 'AUDIT_LOGS',
    retentionDays: 365,
    description:
      'Server-side audit events (case updates, alert decisions, report exports, rule modifications).',
  },
  {
    category: 'BEHAVIOUR_EVENTS',
    retentionDays: 90,
    description:
      'Privacy-safe behavioural metadata (timestamps, durations, categories — zero passwords/keystrokes).',
  },
  {
    category: 'SIMULATION_RUNS',
    retentionDays: 30,
    description:
      'Isolated [SIMULATION] synthetic attack replay runs and temporary test records.',
  },
];

export async function ensureRetentionPolicies() {
  for (const item of DEFAULT_RETENTION_POLICIES) {
    await prisma.retentionPolicy.upsert({
      where: { category: item.category },
      update: {},
      create: item,
    });
  }
  return prisma.retentionPolicy.findMany({ orderBy: { category: 'asc' } });
}

export async function listAuditTrail(query: {
  action?: string;
  entityType?: string;
  userId?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 30));
  const skip = (page - 1) * limit;

  const where: Prisma.AuditLogWhereInput = {};
  if (query.action) where.action = { contains: query.action, mode: 'insensitive' };
  if (query.entityType) where.entityType = query.entityType;
  if (query.userId) where.userId = query.userId;

  const [items, total, actionTypes] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      distinct: ['action'],
      select: { action: true },
      orderBy: { action: 'asc' },
    }),
  ]);

  return {
    items,
    actionTypes: actionTypes.map((a) => a.action),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
    storageNote:
      'Audit entries are persisted as server-side PostgreSQL event logs protected by authenticated RBAC access controls (not claimed as cryptographic WORM storage).',
  };
}

export async function getRiskAndProfileHistory() {
  const [riskAssessments, profileChanges, caseApprovals] = await Promise.all([
    prisma.riskAssessment.findMany({
      where: { customer: { isSimulation: false } },
      include: {
        customer: { select: { id: true, externalId: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    prisma.customerProfile.findMany({
      where: {
        lastProfileChangeAt: { not: null },
        customer: { isSimulation: false },
      },
      include: {
        customer: { select: { id: true, externalId: true, fullName: true } },
      },
      orderBy: { lastProfileChangeAt: 'desc' },
      take: 20,
    }),
    prisma.investigationCase.findMany({
      where: { reviewedAt: { not: null } },
      include: {
        customer: { select: { id: true, externalId: true, fullName: true } },
        reviewedBy: { select: { id: true, name: true, role: true } },
      },
      orderBy: { reviewedAt: 'desc' },
      take: 20,
    }),
  ]);

  return {
    riskAssessments: riskAssessments.map((a) => ({
      id: a.id,
      customerId: a.customerId,
      customerExternalId: a.customer.externalId,
      customerName: a.customer.fullName,
      riskScore: a.riskScore,
      riskLevel: a.riskLevel,
      modelUsed: a.modelUsed,
      modelVersion: a.modelVersion,
      evaluationDurationMs: a.evaluationDurationMs,
      createdAt: a.createdAt.toISOString(),
    })),
    profileChanges: profileChanges.map((p) => ({
      customerId: p.customerId,
      customerExternalId: p.customer.externalId,
      customerName: p.customer.fullName,
      lastProfileChangeAt: p.lastProfileChangeAt?.toISOString() ?? p.updatedAt.toISOString(),
      city: p.city,
      country: p.country,
    })),
    caseApprovals: caseApprovals.map((c) => ({
      caseNumber: c.caseNumber,
      customerName: c.customer.fullName,
      reviewStatus: c.reviewStatus,
      reviewNotes: c.reviewNotes,
      reviewedBy: c.reviewedBy?.name ?? 'Admin',
      reviewedAt: c.reviewedAt?.toISOString() ?? c.updatedAt.toISOString(),
    })),
  };
}

export async function updateRetentionPolicy(
  category: string,
  retentionDays: number,
  actorUserId: string,
  ipAddress?: string
) {
  await ensureRetentionPolicies();

  return prisma.$transaction(async (tx) => {
    const updated = await tx.retentionPolicy.update({
      where: { category },
      data: { retentionDays },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'RETENTION_POLICY_UPDATED',
        entityType: 'RetentionPolicy',
        entityId: updated.id,
        details: { category, retentionDays },
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}

export async function exportComplianceBundle(
  format: 'json' | 'csv',
  actorUserId: string,
  ipAddress?: string
) {
  const logs = await prisma.auditLog.findMany({
    include: {
      user: { select: { name: true, email: true, role: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });

  await prisma.auditLog.create({
    data: {
      userId: actorUserId,
      action: 'COMPLIANCE_REPORT_EXPORTED',
      entityType: 'AuditLog',
      entityId: 'compliance-export',
      details: { format, exportedCount: logs.length },
      ipAddress: ipAddress ?? null,
    },
  });

  if (format === 'csv') {
    const header = 'id,createdAt,action,entityType,entityId,actorName,actorRole,ipAddress';
    const rows = logs.map((l) =>
      [
        l.id,
        l.createdAt.toISOString(),
        l.action,
        l.entityType,
        l.entityId,
        `"${(l.user?.name ?? 'System').replace(/"/g, '""')}"`,
        l.user?.role ?? 'SYSTEM',
        l.ipAddress ?? '',
      ].join(',')
    );
    return {
      filename: `riskpulse-compliance-audit-${Date.now()}.csv`,
      mimeType: 'text/csv; charset=utf-8',
      content: [header, ...rows].join('\n'),
    };
  }

  return {
    filename: `riskpulse-compliance-audit-${Date.now()}.json`,
    mimeType: 'application/json; charset=utf-8',
    content: JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        reportType: 'RiskPulse Compliance & Audit Governance Export',
        count: logs.length,
        logs,
      },
      null,
      2
    ),
  };
}
