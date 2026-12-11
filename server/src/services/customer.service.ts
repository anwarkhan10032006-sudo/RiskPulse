import { KycStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';
import {
  CreateBeneficiaryInput,
  CreateCustomerInput,
  ListCustomersQuery,
  UpdateCustomerInput,
} from '../validators/customer.validator';

export async function createCustomer(
  input: CreateCustomerInput,
  actorUserId?: string,
  ipAddress?: string
) {
  const existing = await prisma.customer.findFirst({
    where: {
      OR: [{ externalId: input.externalId }, { email: input.email }],
    },
    select: { id: true, externalId: true, email: true },
  });

  if (existing) {
    throw new ApiError(
      409,
      existing.email === input.email
        ? 'A customer with this email already exists'
        : 'A customer with this externalId already exists'
    );
  }

  const profileData = {
    address: input.profile?.address ?? input.address ?? null,
    city: input.profile?.city ?? input.city ?? null,
    country: input.profile?.country ?? input.country ?? null,
    occupation: input.profile?.occupation ?? input.occupation ?? null,
    expectedMonthlyVolume:
      input.profile?.expectedMonthlyVolume ?? input.expectedMonthlyVolume ?? 0,
    averageTransactionAmount:
      input.profile?.averageTransactionAmount ??
      input.averageTransactionAmount ??
      0,
    preferredCurrency:
      input.profile?.preferredCurrency ?? input.preferredCurrency ?? 'INR',
  };

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.create({
      data: {
        externalId: input.externalId,
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        kycStatus: input.kycStatus ?? KycStatus.PENDING,
        profile: {
          create: profileData,
        },
      },
      include: {
        profile: true,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId ?? null,
        action: 'CUSTOMER_CREATED',
        entityType: 'Customer',
        entityId: customer.id,
        details: {
          externalId: customer.externalId,
          email: customer.email,
          kycStatus: customer.kycStatus,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return customer;
  });
}

export async function listCustomers(query: ListCustomersQuery) {
  const { search, riskLevel, kycStatus, isFlagged, page, limit } = query;

  const where: Prisma.CustomerWhereInput = { isSimulation: false };
  if (riskLevel) where.riskLevel = riskLevel;
  if (kycStatus) where.kycStatus = kycStatus;
  if (typeof isFlagged === 'boolean') where.isFlagged = isFlagged;
  if (search) {
    where.OR = [
      { fullName: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { externalId: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search, mode: 'insensitive' } },
    ];
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      include: { profile: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.customer.count({ where }),
  ]);

  return {
    items: items.map(({ referenceFaceImage, ...rest }) => ({
      ...rest,
      hasReferenceFace: Boolean(referenceFaceImage),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getCustomerById(id: string) {
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      profile: true,
      devices: {
        orderBy: { lastSeenAt: 'desc' },
      },
      beneficiaries: {
        orderBy: { addedAt: 'desc' },
      },
      riskAssessments: {
        orderBy: { createdAt: 'desc' },
        take: 5,
      },
    },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  return {
    ...customer,
    hasReferenceFace: Boolean(customer.referenceFaceImage),
  };
}

export async function updateCustomer(
  id: string,
  input: UpdateCustomerInput,
  actorUserId?: string,
  ipAddress?: string
) {
  const existing = await prisma.customer.findUnique({
    where: { id },
    include: { profile: true },
  });

  if (!existing) {
    throw new ApiError(404, 'Customer not found');
  }

  const customerUpdate: Prisma.CustomerUpdateInput = {};
  if (input.fullName !== undefined) customerUpdate.fullName = input.fullName;
  if (input.email !== undefined) customerUpdate.email = input.email;
  if (input.phone !== undefined) customerUpdate.phone = input.phone;
  if (input.kycStatus !== undefined) customerUpdate.kycStatus = input.kycStatus;
  if (input.isFlagged !== undefined) customerUpdate.isFlagged = input.isFlagged;

  const profileInput = {
    address: input.profile?.address ?? input.address,
    city: input.profile?.city ?? input.city,
    country: input.profile?.country ?? input.country,
    occupation: input.profile?.occupation ?? input.occupation,
    expectedMonthlyVolume:
      input.profile?.expectedMonthlyVolume ?? input.expectedMonthlyVolume,
    averageTransactionAmount:
      input.profile?.averageTransactionAmount ?? input.averageTransactionAmount,
    preferredCurrency:
      input.profile?.preferredCurrency ?? input.preferredCurrency,
  };

  const definedProfileUpdates = Object.fromEntries(
    Object.entries(profileInput).filter(([, value]) => value !== undefined)
  );
  const hasProfileChange = Object.keys(definedProfileUpdates).length > 0;

  return prisma.$transaction(async (tx) => {
    const now = new Date();

    const updated = await tx.customer.update({
      where: { id },
      data: {
        ...customerUpdate,
        ...(hasProfileChange
          ? {
              profile: existing.profile
                ? {
                    update: {
                      ...definedProfileUpdates,
                      lastProfileChangeAt: now,
                    },
                  }
                : {
                    create: {
                      ...definedProfileUpdates,
                      lastProfileChangeAt: now,
                    },
                  },
            }
          : {}),
      },
      include: { profile: true },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId ?? null,
        action: 'CUSTOMER_UPDATED',
        entityType: 'Customer',
        entityId: id,
        details: {
          updatedCustomerFields: Object.keys(customerUpdate),
          updatedProfileFields: Object.keys(definedProfileUpdates),
          profileChanged: hasProfileChange,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}

export async function getCustomerActivity(id: string) {
  const customer = await prisma.customer.findUnique({
    where: { id },
    select: { id: true, fullName: true, externalId: true },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const [transactions, sessions, behaviourEvents, alerts] = await Promise.all([
    prisma.transaction.findMany({
      where: { customerId: id },
      orderBy: { timestamp: 'desc' },
      take: 25,
    }),
    prisma.customerSession.findMany({
      where: { customerId: id },
      orderBy: { startedAt: 'desc' },
      take: 25,
    }),
    prisma.behaviourEvent.findMany({
      where: { customerId: id },
      orderBy: { timestamp: 'desc' },
      take: 25,
    }),
    prisma.fraudAlert.findMany({
      where: { customerId: id },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
  ]);

  const timeline = [
    ...transactions.map((item) => ({
      type: 'TRANSACTION' as const,
      id: item.id,
      timestamp: item.timestamp,
      summary: `${item.channel} transaction of ${item.currency} ${item.amount} (${item.status})`,
      data: item,
    })),
    ...sessions.map((item) => ({
      type: 'SESSION' as const,
      id: item.id,
      timestamp: item.startedAt,
      summary: `Session started from ${item.ipAddress ?? 'unknown IP'} (${item.location ?? 'unknown location'})`,
      data: item,
    })),
    ...behaviourEvents.map((item) => ({
      type: 'BEHAVIOUR_EVENT' as const,
      id: item.id,
      timestamp: item.timestamp,
      summary: `${item.actionCategory}: ${item.eventType}`,
      data: item,
    })),
    ...alerts.map((item) => ({
      type: 'FRAUD_ALERT' as const,
      id: item.id,
      timestamp: item.createdAt,
      summary: `${item.riskLevel} alert: ${item.title} (${item.status})`,
      data: item,
    })),
  ].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

  return {
    customer,
    timeline,
  };
}

export async function getCustomerRisk(id: string) {
  const customer = await prisma.customer.findUnique({
    where: { id },
    select: {
      id: true,
      externalId: true,
      fullName: true,
      riskScore: true,
      riskLevel: true,
      isFlagged: true,
      riskAssessments: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  return customer;
}

export async function addBeneficiary(
  customerId: string,
  input: CreateBeneficiaryInput,
  actorUserId?: string,
  ipAddress?: string
) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: { profile: true },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  return prisma.$transaction(async (tx) => {
    const beneficiary = await tx.beneficiary.create({
      data: {
        customerId,
        name: input.name,
        accountNumber: input.accountNumber,
        bankCode: input.bankCode,
        relationship: input.relationship ?? null,
        isVerified: input.isVerified ?? false,
      },
    });

    const now = new Date();
    if (customer.profile) {
      await tx.customerProfile.update({
        where: { customerId },
        data: { lastProfileChangeAt: now },
      });
    } else {
      await tx.customerProfile.create({
        data: { customerId, lastProfileChangeAt: now },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: actorUserId ?? null,
        action: 'CUSTOMER_UPDATED',
        entityType: 'Customer',
        entityId: customerId,
        details: {
          subAction: 'BENEFICIARY_ADDED',
          beneficiaryId: beneficiary.id,
          bankCode: beneficiary.bankCode,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return beneficiary;
  });
}
