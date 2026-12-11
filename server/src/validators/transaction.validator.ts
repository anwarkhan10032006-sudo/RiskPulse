import { RiskLevel, TransactionStatus } from '@prisma/client';
import { z } from 'zod';

export const createTransactionSchema = {
  body: z.object({
    customerId: z.string().trim().min(1, 'customerId is required'),
    beneficiaryId: z.string().trim().min(1).optional(),
    deviceId: z.string().trim().min(1).optional(),
    amount: z.coerce.number().positive('Transaction amount must be positive'),
    currency: z.string().trim().min(3).max(10).default('INR'),
    channel: z.string().trim().min(1, 'channel is required').max(50),
    ipAddress: z.string().trim().max(100).optional(),
    location: z.string().trim().max(150).optional(),
    country: z.string().trim().max(100).optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    timestamp: z.coerce.date().optional(),
    isSimulation: z.coerce.boolean().optional(),
  }),
};

export const listTransactionsSchema = {
  query: z.object({
    status: z.nativeEnum(TransactionStatus).optional(),
    riskLevel: z.nativeEnum(RiskLevel).optional(),
    customerId: z.string().trim().min(1).optional(),
    minAmount: z.coerce.number().min(0).optional(),
    maxAmount: z.coerce.number().min(0).optional(),
    includeSimulation: z.coerce.boolean().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const transactionIdParamSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Transaction ID is required'),
  }),
};

export const customerTransactionsSchema = {
  params: z.object({
    id: z.string().trim().min(1, 'Customer ID is required'),
  }),
  query: z.object({
    status: z.nativeEnum(TransactionStatus).optional(),
    riskLevel: z.nativeEnum(RiskLevel).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export type CreateTransactionInput = z.infer<
  typeof createTransactionSchema.body
>;
export type ListTransactionsQuery = z.infer<
  typeof listTransactionsSchema.query
>;
export type CustomerTransactionsQuery = z.infer<
  typeof customerTransactionsSchema.query
>;
