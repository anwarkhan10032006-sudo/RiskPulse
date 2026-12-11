import { Prisma, TransactionStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { evaluateTransactionRisk } from '../risk-engine/scorer';
import { emitTransactionCreated } from '../sockets/alert.socket';
import { ApiError } from '../utils/ApiError';
import {
  CreateTransactionInput,
  CustomerTransactionsQuery,
  ListTransactionsQuery,
} from '../validators/transaction.validator';

export async function ingestTransaction(input: CreateTransactionInput) {
  const customer = await prisma.customer.findUnique({
    where: { id: input.customerId },
    select: { id: true },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  if (input.beneficiaryId) {
    const beneficiary = await prisma.beneficiary.findUnique({
      where: { id: input.beneficiaryId },
      select: { id: true },
    });
    if (!beneficiary) {
      throw new ApiError(404, 'Beneficiary not found');
    }
  }

  if (input.deviceId) {
    const device = await prisma.device.findUnique({
      where: { id: input.deviceId },
      select: { id: true },
    });
    if (!device) {
      throw new ApiError(404, 'Device not found');
    }
  }

  const created = await prisma.transaction.create({
    data: {
      customerId: input.customerId,
      beneficiaryId: input.beneficiaryId ?? null,
      deviceId: input.deviceId ?? null,
      amount: input.amount,
      currency: input.currency,
      channel: input.channel,
      status: TransactionStatus.PENDING,
      ipAddress: input.ipAddress ?? null,
      location: input.location ?? null,
      country: input.country ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      isSimulation: Boolean(input.isSimulation),
      timestamp: input.timestamp ?? new Date(),
    },
  });

  const evaluation = await evaluateTransactionRisk(created.id);

  const transaction = await prisma.transaction.update({
    where: { id: created.id },
    data: {
      riskScore: evaluation.riskScore,
      riskLevel: evaluation.riskLevel,
      status: evaluation.recommendedTransactionStatus,
    },
    include: {
      beneficiary: true,
      device: true,
      riskAssessment: true,
      customer: {
        select: { id: true, externalId: true, fullName: true },
      },
    },
  });

  if (!transaction.isSimulation) {
    emitTransactionCreated(transaction);
  }

  return {
    transaction,
    riskAssessment: evaluation.riskAssessment,
    ...(evaluation.alert ? { alert: evaluation.alert } : {}),
  };
}

export async function listTransactions(query: ListTransactionsQuery) {
  const {
    status,
    riskLevel,
    customerId,
    minAmount,
    maxAmount,
    includeSimulation,
    page,
    limit,
  } = query;

  const where: Prisma.TransactionWhereInput = {};
  if (!includeSimulation) {
    where.isSimulation = false;
  }
  if (status) where.status = status;
  if (riskLevel) where.riskLevel = riskLevel;
  if (customerId) where.customerId = customerId;
  if (minAmount !== undefined || maxAmount !== undefined) {
    where.amount = {
      ...(minAmount !== undefined ? { gte: minAmount } : {}),
      ...(maxAmount !== undefined ? { lte: maxAmount } : {}),
    };
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            externalId: true,
            fullName: true,
            email: true,
            profile: {
              select: {
                averageTransactionAmount: true,
                expectedMonthlyVolume: true,
                preferredCurrency: true,
              },
            },
          },
        },
        beneficiary: true,
        device: {
          select: {
            id: true,
            fingerprintHash: true,
            deviceName: true,
            isTrusted: true,
          },
        },
        riskAssessment: true,
        fraudAlerts: {
          select: { id: true, status: true, riskLevel: true },
          take: 3,
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { timestamp: 'desc' },
      skip,
      take: limit,
    }),
    prisma.transaction.count({ where }),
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

export async function getTransactionById(id: string) {
  const transaction = await prisma.transaction.findUnique({
    where: { id },
    include: {
      customer: {
        include: { profile: true },
      },
      beneficiary: true,
      device: {
        include: {
          signatures: {
            where: { isActive: true },
          },
        },
      },
      riskAssessment: true,
      fraudAlerts: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!transaction) {
    throw new ApiError(404, 'Transaction not found');
  }

  return transaction;
}

export async function getCustomerTransactions(
  customerId: string,
  query: CustomerTransactionsQuery
) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const { status, riskLevel, page, limit } = query;
  const where: Prisma.TransactionWhereInput = { customerId };
  if (status) where.status = status;
  if (riskLevel) where.riskLevel = riskLevel;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: {
        beneficiary: true,
        device: {
          select: {
            id: true,
            fingerprintHash: true,
            deviceName: true,
            isTrusted: true,
          },
        },
        riskAssessment: true,
      },
      orderBy: { timestamp: 'desc' },
      skip,
      take: limit,
    }),
    prisma.transaction.count({ where }),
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
