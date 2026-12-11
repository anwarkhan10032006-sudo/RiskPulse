import { AlertStatus, RiskLevel } from '@prisma/client';
import { z } from 'zod';

export const alertIdParamSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Alert ID is required'),
  }),
};

export const listAlertsSchema = {
  query: z.object({
    status: z.nativeEnum(AlertStatus).optional(),
    riskLevel: z.nativeEnum(RiskLevel).optional(),
    customerId: z.string().trim().min(1).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const alertHistorySchema = {
  query: z.object({
    riskLevel: z.nativeEnum(RiskLevel).optional(),
    customerId: z.string().trim().min(1).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const resolveAlertSchema = {
  params: alertIdParamSchema.params,
  body: z.object({
    status: z.enum([AlertStatus.RESOLVED, AlertStatus.FALSE_POSITIVE]),
    resolutionNote: z.string().trim().max(1000).optional(),
  }),
};

export const assignAlertSchema = {
  params: alertIdParamSchema.params,
  body: z.object({
    assignedToId: z.string().trim().min(1).nullable(),
  }),
};

export const escalateAlertSchema = {
  params: alertIdParamSchema.params,
  body: z.object({
    reason: z.string().trim().min(3, 'Escalation reason is required').max(1000),
  }),
};

export type ListAlertsQuery = z.infer<typeof listAlertsSchema.query>;
export type AlertHistoryQuery = z.infer<typeof alertHistorySchema.query>;
export type ResolveAlertInput = z.infer<typeof resolveAlertSchema.body>;
export type AssignAlertInput = z.infer<typeof assignAlertSchema.body>;
export type EscalateAlertInput = z.infer<typeof escalateAlertSchema.body>;
