import crypto from 'crypto';
import { CaseStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';
import {
  AddCaseAttachmentInput,
  AddCaseFeedbackInput,
  AddCaseNoteInput,
  CreateCaseInput,
  ListCasesQuery,
  ReviewCaseInput,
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

  const defaultDue = new Date(
    Date.now() +
      (input.priority === 'CRITICAL'
        ? 4 * 3_600_000
        : input.priority === 'HIGH'
          ? 24 * 3_600_000
          : 72 * 3_600_000)
  );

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
        dueAt: input.dueAt ?? defaultDue,
        relatedCaseIds: input.relatedCaseIds ?? [],
      },
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
      },
    });

    await tx.caseStatusHistory.create({
      data: {
        caseId: created.id,
        actorId: actorUserId,
        fromStatus: null,
        toStatus: CaseStatus.OPEN,
        reason: 'Case initialized in investigation workbench',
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
      reviewedBy: { select: userSummarySelect },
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
      statusHistory: {
        include: {
          actor: { select: userSummarySelect },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!investigationCase) {
    throw new ApiError(404, 'Investigation case not found');
  }

  const [recentFraudAlerts, relatedCases] = await Promise.all([
    prisma.fraudAlert.findMany({
      where: { customerId: investigationCase.customerId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    investigationCase.relatedCaseIds.length > 0
      ? prisma.investigationCase.findMany({
          where: {
            OR: [
              { id: { in: investigationCase.relatedCaseIds } },
              { caseNumber: { in: investigationCase.relatedCaseIds } },
            ],
          },
          select: {
            id: true,
            caseNumber: true,
            title: true,
            status: true,
            priority: true,
          },
        })
      : Promise.resolve([]),
  ]);

  return {
    ...investigationCase,
    recentFraudAlerts,
    relatedCases,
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
  if (input.status !== undefined) {
    updateData.status = input.status;
    if (input.status === CaseStatus.ESCALATED) {
      updateData.escalatedAt = new Date();
    }
  }
  if (input.priority !== undefined) updateData.priority = input.priority;
  if (input.assignedToId !== undefined)
    updateData.assignedToId = input.assignedToId;
  if (input.summary !== undefined) updateData.summary = input.summary;
  if (input.dueAt !== undefined) updateData.dueAt = input.dueAt;
  if (input.escalationReason !== undefined)
    updateData.escalationReason = input.escalationReason;
  if (input.closureReason !== undefined)
    updateData.closureReason = input.closureReason;
  if (input.relatedCaseIds !== undefined)
    updateData.relatedCaseIds = input.relatedCaseIds;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.investigationCase.update({
      where: { id },
      data: updateData,
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
        reviewedBy: { select: userSummarySelect },
      },
    });

    if (input.status !== undefined && input.status !== existing.status) {
      await tx.caseStatusHistory.create({
        data: {
          caseId: id,
          actorId: actorUserId,
          fromStatus: existing.status,
          toStatus: input.status,
          reason:
            input.escalationReason ??
            input.closureReason ??
            `Status transitioned from ${existing.status} to ${input.status}`,
        },
      });
    }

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

    if (!input.isTruePositive) {
      const targetCase = await tx.investigationCase.findUnique({
        where: { id: caseId },
        select: { customerId: true },
      });
      if (targetCase) {
        const latestAssessment = await tx.riskAssessment.findFirst({
          where: { customerId: targetCase.customerId },
          orderBy: { createdAt: 'desc' },
          select: { triggeredSignals: true },
        });
        if (latestAssessment && Array.isArray(latestAssessment.triggeredSignals)) {
          for (const rawSig of latestAssessment.triggeredSignals) {
            if (
              rawSig &&
              typeof rawSig === 'object' &&
              'code' in rawSig &&
              typeof rawSig.code === 'string'
            ) {
              await tx.riskRuleConfig.updateMany({
                where: { code: rawSig.code },
                data: { falsePositiveCount: { increment: 1 } },
              });
            }
          }
        }
      }
    }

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

export async function listCaseAssignees() {
  return prisma.user.findMany({
    where: {
      isActive: true,
      role: { in: [Role.ADMIN, Role.INVESTIGATOR] },
    },
    select: userSummarySelect,
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  });
}

export async function addCaseAttachment(
  caseId: string,
  input: AddCaseAttachmentInput,
  actorId: string,
  ipAddress?: string
) {
  const existing = await prisma.investigationCase.findUnique({
    where: { id: caseId },
    select: { id: true, evidenceAttachments: true },
  });
  if (!existing) throw new ApiError(404, 'Investigation case not found');

  const currentList = Array.isArray(existing.evidenceAttachments)
    ? (existing.evidenceAttachments as Array<Record<string, unknown>>)
    : [];
  const nextAttachment = {
    id: `ATT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    title: input.title,
    entityType: input.entityType,
    entityId: input.entityId,
    notes: input.notes ?? null,
    addedById: actorId,
    addedAt: new Date().toISOString(),
  };

  return prisma.$transaction(async (tx) => {
    const updated = await tx.investigationCase.update({
      where: { id: caseId },
      data: {
        evidenceAttachments: [...currentList, nextAttachment] as Prisma.InputJsonValue,
      },
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorId,
        action: 'CASE_EVIDENCE_ATTACHED',
        entityType: 'InvestigationCase',
        entityId: caseId,
        details: nextAttachment,
        ipAddress: ipAddress ?? null,
      },
    });

    return { case: updated, attachment: nextAttachment };
  });
}

export async function reviewCase(
  caseId: string,
  input: ReviewCaseInput,
  reviewerId: string,
  ipAddress?: string
) {
  const existing = await prisma.investigationCase.findUnique({
    where: { id: caseId },
    select: { id: true, status: true },
  });
  if (!existing) throw new ApiError(404, 'Investigation case not found');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.investigationCase.update({
      where: { id: caseId },
      data: {
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        reviewStatus: input.reviewStatus,
        reviewNotes: input.reviewNotes,
      },
      include: {
        customer: { select: customerSummarySelect },
        assignedTo: { select: userSummarySelect },
        reviewedBy: { select: userSummarySelect },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: reviewerId,
        action: 'CASE_SUPERVISOR_REVIEWED',
        entityType: 'InvestigationCase',
        entityId: caseId,
        details: {
          reviewStatus: input.reviewStatus,
          reviewNotes: input.reviewNotes,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}

export async function buildCaseReport(
  caseId: string,
  actorId: string,
  ipAddress?: string
) {
  const detail = await getCaseById(caseId);
  const transactions = await prisma.transaction.findMany({
    where: { customerId: detail.customerId, isSimulation: false },
    include: { riskAssessment: true, beneficiary: true },
    orderBy: { timestamp: 'desc' },
    take: 25,
  });

  await prisma.auditLog.create({
    data: {
      userId: actorId,
      action: 'CASE_REPORT_EXPORTED',
      entityType: 'InvestigationCase',
      entityId: detail.id,
      details: {
        caseNumber: detail.caseNumber,
        transactionCount: transactions.length,
        noteCount: detail.notes.length,
      },
      ipAddress: ipAddress ?? null,
    },
  });

  return {
    filename: `riskpulse-case-${detail.caseNumber}.json`,
    mimeType: 'application/json; charset=utf-8',
    content: JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        reportType: 'RiskPulse Formal Investigation Case Dossier',
        case: detail,
        transactions,
        disclaimer:
          'This dossier documents objective transaction, device, and behavioural indicators alongside investigator review records. Suspicion indicators require human determination prior to enforcement.',
      },
      null,
      2
    ),
  };
}
