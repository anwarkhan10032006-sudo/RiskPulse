import { AlertStatus, CaseStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { emitAlertUpdated } from '../sockets/alert.socket';
import { ApiError } from '../utils/ApiError';
import {
  AlertHistoryQuery,
  AssignAlertInput,
  EscalateAlertInput,
  ListAlertsQuery,
  ResolveAlertInput,
} from '../validators/alert.validator';

const userSummarySelect = {
  id: true,
  name: true,
  email: true,
  role: true,
} as const;

const customerSummarySelect = {
  id: true,
  externalId: true,
  fullName: true,
  email: true,
  riskScore: true,
  riskLevel: true,
  isFlagged: true,
} as const;

export async function listAlerts(query: ListAlertsQuery) {
  const { status, riskLevel, customerId, page, limit } = query;

  const where: Prisma.FraudAlertWhereInput = {
    isSimulation: false,
    customer: { isSimulation: false },
  };
  if (status) where.status = status;
  if (riskLevel) where.riskLevel = riskLevel;
  if (customerId) where.customerId = customerId;

  const skip = (page - 1) * limit;
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [items, total, alertsToday] = await Promise.all([
    prisma.fraudAlert.findMany({
      where,
      include: {
        customer: { select: customerSummarySelect },
        transaction: true,
        riskAssessment: true,
        assignedTo: { select: userSummarySelect },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.fraudAlert.count({ where }),
    prisma.fraudAlert.count({
      where: {
        isSimulation: false,
        customer: { isSimulation: false },
        createdAt: { gte: startOfDay },
      },
    }),
  ]);

  return {
    items,
    summary: { alertsToday },
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function listAlertHistory(query: AlertHistoryQuery) {
  const { riskLevel, customerId, page, limit } = query;

  const where: Prisma.FraudAlertWhereInput = {
    isSimulation: false,
    customer: { isSimulation: false },
    status: { in: [AlertStatus.RESOLVED, AlertStatus.FALSE_POSITIVE] },
  };
  if (riskLevel) where.riskLevel = riskLevel;
  if (customerId) where.customerId = customerId;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.fraudAlert.findMany({
      where,
      include: {
        customer: { select: customerSummarySelect },
        transaction: true,
        riskAssessment: true,
        acknowledgedBy: { select: userSummarySelect },
        resolvedBy: { select: userSummarySelect },
      },
      orderBy: { updatedAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.fraudAlert.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getAlertById(id: string) {
  const alert = await prisma.fraudAlert.findUnique({
    where: { id },
    include: {
      customer: { include: { profile: true } },
      transaction: true,
      riskAssessment: true,
      acknowledgedBy: { select: userSummarySelect },
      resolvedBy: { select: userSummarySelect },
    },
  });

  if (!alert) {
    throw new ApiError(404, 'Fraud alert not found');
  }

  return alert;
}

export async function acknowledgeAlert(
  id: string,
  actorUserId: string,
  ipAddress?: string
) {
  const existing = await prisma.fraudAlert.findUnique({
    where: { id },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, 'Fraud alert not found');
  }

  if (
    existing.status === AlertStatus.RESOLVED ||
    existing.status === AlertStatus.FALSE_POSITIVE
  ) {
    throw new ApiError(
      400,
      `Cannot acknowledge alert because it is already ${existing.status}`
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const alert = await tx.fraudAlert.update({
      where: { id },
      data: {
        status: AlertStatus.ACKNOWLEDGED,
        acknowledgedById: actorUserId,
      },
      include: {
        customer: { select: customerSummarySelect },
        transaction: true,
        riskAssessment: true,
        acknowledgedBy: { select: userSummarySelect },
        resolvedBy: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'ALERT_ACKNOWLEDGED',
        entityType: 'FraudAlert',
        entityId: id,
        details: {
          previousStatus: existing.status,
          newStatus: AlertStatus.ACKNOWLEDGED,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return alert;
  });

  emitAlertUpdated(updated);
  return updated;
}

export async function resolveAlert(
  id: string,
  input: ResolveAlertInput,
  actorUserId: string,
  ipAddress?: string
) {
  const existing = await prisma.fraudAlert.findUnique({
    where: { id },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, 'Fraud alert not found');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const alert = await tx.fraudAlert.update({
      where: { id },
      data: {
        status: input.status,
        resolvedById: actorUserId,
        resolutionNote: input.resolutionNote ?? null,
      },
      include: {
        customer: { select: customerSummarySelect },
        transaction: true,
        riskAssessment: true,
        acknowledgedBy: { select: userSummarySelect },
        resolvedBy: { select: userSummarySelect },
        assignedTo: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'ALERT_RESOLVED',
        entityType: 'FraudAlert',
        entityId: id,
        details: {
          previousStatus: existing.status,
          newStatus: input.status,
          resolutionNote: input.resolutionNote ?? null,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return alert;
  });

  emitAlertUpdated(updated);
  return updated;
}

export async function assignAlert(
  id: string,
  input: AssignAlertInput,
  actorUserId: string,
  ipAddress?: string
) {
  const existing = await prisma.fraudAlert.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Fraud alert not found');

  const updated = await prisma.$transaction(async (tx) => {
    const alert = await tx.fraudAlert.update({
      where: { id },
      data: { assignedToId: input.assignedToId },
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'ALERT_ASSIGNED',
        entityType: 'FraudAlert',
        entityId: id,
        details: { assignedToId: input.assignedToId },
        ipAddress: ipAddress ?? null,
      },
    });

    return alert;
  });

  emitAlertUpdated(updated);
  return updated;
}

export async function escalateAlert(
  id: string,
  input: EscalateAlertInput,
  actorUserId: string,
  ipAddress?: string
) {
  const existing = await prisma.fraudAlert.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Fraud alert not found');

  const updated = await prisma.$transaction(async (tx) => {
    const alert = await tx.fraudAlert.update({
      where: { id },
      data: {
        status: AlertStatus.INVESTIGATING,
        escalatedAt: new Date(),
        escalationReason: input.reason,
      },
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'ALERT_ESCALATED',
        entityType: 'FraudAlert',
        entityId: id,
        details: { reason: input.reason },
        ipAddress: ipAddress ?? null,
      },
    });

    return alert;
  });

  emitAlertUpdated(updated);
  return updated;
}

export async function convertAlertToCase(
  id: string,
  actorUserId: string,
  ipAddress?: string
) {
  const alert = await prisma.fraudAlert.findUnique({
    where: { id },
    include: { customer: true },
  });
  if (!alert) throw new ApiError(404, 'Fraud alert not found');

  if (alert.convertedCaseId) {
    const existingCase = await prisma.investigationCase.findUnique({
      where: { id: alert.convertedCaseId },
    });
    if (existingCase) return { alert, investigationCase: existingCase };
  }

  const caseNumber = `CASE-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;

  const result = await prisma.$transaction(async (tx) => {
    const investigationCase = await tx.investigationCase.create({
      data: {
        caseNumber,
        customerId: alert.customerId,
        assignedToId: alert.assignedToId ?? actorUserId,
        title: `Escalated Alert: ${alert.title}`,
        summary: alert.description,
        priority: alert.riskLevel,
        status: CaseStatus.OPEN,
        dueAt: new Date(Date.now() + 24 * 3_600_000),
      },
    });

    await tx.caseStatusHistory.create({
      data: {
        caseId: investigationCase.id,
        actorId: actorUserId,
        fromStatus: null,
        toStatus: CaseStatus.OPEN,
        reason: `Converted from FraudAlert ${alert.id}`,
      },
    });

    const updatedAlert = await tx.fraudAlert.update({
      where: { id },
      data: {
        status: AlertStatus.INVESTIGATING,
        convertedCaseId: investigationCase.id,
      },
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'ALERT_CONVERTED_TO_CASE',
        entityType: 'FraudAlert',
        entityId: id,
        details: {
          caseId: investigationCase.id,
          caseNumber: investigationCase.caseNumber,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return { alert: updatedAlert, investigationCase };
  });

  emitAlertUpdated(result.alert);
  return result;
}
