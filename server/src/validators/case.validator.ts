import { CaseStatus, RiskLevel } from '@prisma/client';
import { z } from 'zod';

export const caseIdParamSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Case ID is required'),
  }),
};

export const listCasesSchema = {
  query: z.object({
    status: z.nativeEnum(CaseStatus).optional(),
    priority: z.nativeEnum(RiskLevel).optional(),
    assignedToId: z.string().trim().min(1).optional(),
    customerId: z.string().trim().min(1).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const createCaseSchema = {
  body: z.object({
    customerId: z.string().trim().min(1, 'customerId is required'),
    title: z.string().trim().min(3, 'title is required').max(200),
    summary: z.string().trim().min(5, 'summary is required').max(4000),
    priority: z.nativeEnum(RiskLevel).default(RiskLevel.HIGH),
    assignedToId: z.string().trim().min(1).optional(),
    dueAt: z.coerce.date().optional(),
    relatedCaseIds: z.array(z.string().trim().min(1)).max(20).optional(),
  }),
};

export const updateCaseSchema = {
  params: caseIdParamSchema.params,
  body: z.object({
    status: z.nativeEnum(CaseStatus).optional(),
    priority: z.nativeEnum(RiskLevel).optional(),
    assignedToId: z.string().trim().min(1).nullable().optional(),
    summary: z.string().trim().min(5).max(4000).optional(),
    dueAt: z.coerce.date().nullable().optional(),
    escalationReason: z.string().trim().max(2000).optional(),
    closureReason: z.string().trim().max(2000).optional(),
    relatedCaseIds: z.array(z.string().trim().min(1)).max(20).optional(),
  }),
};

export const addCaseAttachmentSchema = {
  params: caseIdParamSchema.params,
  body: z.object({
    title: z.string().trim().min(2).max(200),
    entityType: z.enum(['TRANSACTION', 'DEVICE', 'ALERT', 'NETWORK', 'DOCUMENT', 'NOTE']),
    entityId: z.string().trim().min(1).max(200),
    notes: z.string().trim().max(1000).optional(),
  }),
};

export const reviewCaseSchema = {
  params: caseIdParamSchema.params,
  body: z.object({
    reviewStatus: z.enum(['APPROVED', 'CHANGES_REQUESTED']),
    reviewNotes: z.string().trim().min(3).max(2000),
  }),
};

export const addCaseNoteSchema = {
  params: caseIdParamSchema.params,
  body: z.object({
    content: z.string().trim().min(1, 'Note content is required').max(4000),
  }),
};

export const addCaseFeedbackSchema = {
  params: caseIdParamSchema.params,
  body: z.object({
    isTruePositive: z.boolean(),
    reason: z.string().trim().min(3, 'Reason is required').max(2000),
    alertId: z.string().trim().min(1).optional(),
  }),
};

export type ListCasesQuery = z.infer<typeof listCasesSchema.query>;
export type CreateCaseInput = z.infer<typeof createCaseSchema.body>;
export type UpdateCaseInput = z.infer<typeof updateCaseSchema.body>;
export type AddCaseAttachmentInput = z.infer<typeof addCaseAttachmentSchema.body>;
export type ReviewCaseInput = z.infer<typeof reviewCaseSchema.body>;
export type AddCaseNoteInput = z.infer<typeof addCaseNoteSchema.body>;
export type AddCaseFeedbackInput = z.infer<typeof addCaseFeedbackSchema.body>;
