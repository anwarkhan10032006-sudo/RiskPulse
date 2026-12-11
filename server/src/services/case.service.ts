import crypto from 'crypto';
import { CaseStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';
import {
  AddCaseFeedbackInput,
  AddCaseNoteInput,
  CreateCaseInput,
  ListCasesQuery,
  UpdateCaseInput,
} from '../validators/case.validator';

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

async function generateUniqueCaseNumber(): Promise<string> {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 10; attempt++) {
    const suffix = crypto.randomInt(1000, 9999);
    const candidate = `CASE-${year}-${suffix}`;
    const existing = await prisma.investigationCase.findUnique({
      where: { caseNumber: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `CASE-${year}-${Date.now().toString().slice(-6)}`;
}

export async function listCases(query: ListCasesQuery) {
  const { status, priority, assignedToId, customerId, page, limit } = query;

  const where: Prisma.InvestigationCaseWhereInput = {};
  if (status) where.status = status;
  if (priority) where.priority = priority;
  if (assignedToId) where.assignedToId = assignedToId;
  if (customerId) where.customerId = customerId;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.investigationCase.findMany({
      where,
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
        _count: {
          select: { notes: true, feedback: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.investigationCase.count({ where }),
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

export async function createCase(
  input: CreateCaseInput,
  actorUserId: string,
  ipAddress?: string
) {
  const customer = await prisma.customer.findUnique({
    where: { id: input.customerId },
    select: { id: true },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  if (input.assignedToId) {
    const assignee = await prisma.user.findUnique({
      where: { id: input.assignedToId },
      select: { id: true, isActive: true },
    });
    if (!assignee || !assignee.isActive) {
      throw new ApiError(404, 'Assigned investigator user not found or inactive');
    }
  }

  const caseNumber = await generateUniqueCaseNumber();

  return prisma.$transaction(async (tx) => {
    const created = await tx.investigationCase.create({
      data: {
        caseNumber,
        customerId: input.customerId,
        assignedToId: input.assignedToId ?? null,
        title: input.title,
        summary: input.summary,
        priority: input.priority,
        status: CaseStatus.OPEN,
      },
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'CASE_CREATED',
        entityType: 'InvestigationCase',
        entityId: created.id,
        details: {
          caseNumber: created.caseNumber,
          customerId: created.customerId,
          priority: created.priority,
          assignedToId: created.assignedToId,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return created;
  });
}

export async function getCaseById(id: string) {
  const investigationCase = await prisma.investigationCase.findUnique({
    where: { id },
    include: {
      customer: { include: { profile: true } },
      assignedTo: { select: userSummarySelect },
      notes: {
        include: {
          author: { select: userSummarySelect },
        },
        orderBy: { createdAt: 'desc' },
      },
      feedback: {
        include: {
          investigator: { select: userSummarySelect },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!investigationCase) {
    throw new ApiError(404, 'Investigation case not found');
  }

  const recentFraudAlerts = await prisma.fraudAlert.findMany({
    where: { customerId: investigationCase.customerId },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  return {
    ...investigationCase,
    recentFraudAlerts,
  };
}

export async function updateCase(
  id: string,
  input: UpdateCaseInput,
  actorUserId: string,
  ipAddress?: string
) {
  const existing = await prisma.investigationCase.findUnique({
    where: { id },
    select: { id: true, status: true, priority: true, assignedToId: true },
  });

  if (!existing) {
    throw new ApiError(404, 'Investigation case not found');
  }

  if (input.assignedToId) {
    const assignee = await prisma.user.findUnique({
      where: { id: input.assignedToId },
      select: { id: true, isActive: true },
    });
    if (!assignee || !assignee.isActive) {
      throw new ApiError(404, 'Assigned investigator user not found or inactive');
    }
  }

  const updateData: Prisma.InvestigationCaseUncheckedUpdateInput = {};
  if (input.status !== undefined) updateData.status = input.status;
  if (input.priority !== undefined) updateData.priority = input.priority;
  if (input.assignedToId !== undefined)
    updateData.assignedToId = input.assignedToId;
  if (input.summary !== undefined) updateData.summary = input.summary;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.investigationCase.update({
      where: { id },
      data: updateData,
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'CASE_UPDATED',
        entityType: 'InvestigationCase',
        entityId: id,
        details: {
          updatedFields: Object.keys(updateData),
          previousStatus: existing.status,
          newStatus: updated.status,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}

export async function addCaseNote(
  caseId: string,
  input: AddCaseNoteInput,
  authorId: string
) {
  const existingCase = await prisma.investigationCase.findUnique({
    where: { id: caseId },
    select: { id: true },
  });

  if (!existingCase) {
    throw new ApiError(404, 'Investigation case not found');
  }

  return prisma.investigationNote.create({
    data: {
      caseId,
      authorId,
      content: input.content,
    },
    include: {
      author: { select: userSummarySelect },
    },
  });
}

export async function addCaseFeedback(
  caseId: string,
  input: AddCaseFeedbackInput,
  investigatorId: string,
  ipAddress?: string
) {
  const existingCase = await prisma.investigationCase.findUnique({
    where: { id: caseId },
    select: { id: true },
  });

  if (!existingCase) {
    throw new ApiError(404, 'Investigation case not found');
  }

  if (input.alertId) {
    const alert = await prisma.fraudAlert.findUnique({
      where: { id: input.alertId },
      select: { id: true },
    });
    if (!alert) {
      throw new ApiError(404, 'Referenced fraud alert not found');
    }
  }

  return prisma.$transaction(async (tx) => {
    const feedback = await tx.investigatorFeedback.create({
      data: {
        caseId,
        alertId: input.alertId ?? null,
        investigatorId,
        isTruePositive: input.isTruePositive,
        reason: input.reason,
      },
      include: {
        investigator: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: investigatorId,
        action: 'FEEDBACK_SUBMITTED',
        entityType: 'InvestigatorFeedback',
        entityId: feedback.id,
        details: {
          caseId,
          alertId: input.alertId ?? null,
          isTruePositive: input.isTruePositive,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return feedback;
  });
}
