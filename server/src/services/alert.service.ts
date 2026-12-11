import { AlertStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { emitAlertUpdated } from '../sockets/alert.socket';
import { ApiError } from '../utils/ApiError';
import {
  AlertHistoryQuery,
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

  const where: Prisma.FraudAlertWhereInput = {};
  if (status) where.status = status;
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
      },
      orderBy: { createdAt: 'desc' },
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

export async function listAlertHistory(query: AlertHistoryQuery) {
  const { riskLevel, customerId, page, limit } = query;

  const where: Prisma.FraudAlertWhereInput = {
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
