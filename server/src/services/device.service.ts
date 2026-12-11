import crypto from 'crypto';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';
import {
  RegisterDeviceInput,
  VerifyDeviceInput,
} from '../validators/device.validator';

export async function registerDevice(input: RegisterDeviceInput) {
  const customer = await prisma.customer.findUnique({
    where: { id: input.customerId },
    select: { id: true },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  if (input.publicKey) {
    try {
      const keyObject = crypto.createPublicKey(input.publicKey);
      if (keyObject.type !== 'public') {
        throw new ApiError(400, 'Provided key is not a valid public key');
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(400, 'Invalid PEM public key format');
    }
  }

  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const existingDevice = await tx.device.findUnique({
      where: { fingerprintHash: input.fingerprintHash },
    });

    const device = existingDevice
      ? await tx.device.update({
          where: { id: existingDevice.id },
          data: {
            deviceName: input.deviceName ?? existingDevice.deviceName,
            os: input.os ?? existingDevice.os,
            browser: input.browser ?? existingDevice.browser,
            isTrusted:
              input.isTrusted !== undefined
                ? input.isTrusted
                : existingDevice.isTrusted,
            lastSeenAt: now,
          },
        })
      : await tx.device.create({
          data: {
            customerId: input.customerId,
            fingerprintHash: input.fingerprintHash,
            deviceName: input.deviceName ?? null,
            os: input.os ?? null,
            browser: input.browser ?? null,
            isTrusted: input.isTrusted ?? false,
            firstSeenAt: now,
            lastSeenAt: now,
          },
        });

    if (input.publicKey) {
      await tx.deviceSignature.create({
        data: {
          deviceId: device.id,
          publicKey: input.publicKey,
          algorithm: input.algorithm,
          isActive: true,
        },
      });
    }

    return tx.device.findUniqueOrThrow({
      where: { id: device.id },
      include: {
        signatures: {
          where: { isActive: true },
          orderBy: { registeredAt: 'desc' },
        },
      },
    });
  });
}

export async function listCustomerDevices(customerId: string) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true },
  });

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  return prisma.device.findMany({
    where: { customerId },
    include: {
      signatures: {
        where: { isActive: true },
        orderBy: { registeredAt: 'desc' },
      },
    },
    orderBy: { lastSeenAt: 'desc' },
  });
}

export async function verifyDeviceSignature(input: VerifyDeviceInput): Promise<{
  verified: boolean;
  deviceId: string;
  algorithm: string | null;
  reason?: string;
}> {
  const device = await prisma.device.findUnique({
    where: { id: input.deviceId },
    include: {
      signatures: {
        where: { isActive: true },
        orderBy: { registeredAt: 'desc' },
      },
    },
  });

  if (!device) {
    throw new ApiError(404, 'Device not found');
  }

  if (device.signatures.length === 0) {
    return {
      verified: false,
      deviceId: device.id,
      algorithm: null,
      reason: 'No active public-key signature registered for this device',
    };
  }

  const challengeBuffer = Buffer.from(input.challenge, 'utf8');
  const signatureBuffer = Buffer.from(input.signatureBase64, 'base64');

  if (signatureBuffer.length === 0) {
    return {
      verified: false,
      deviceId: device.id,
      algorithm: device.signatures[0].algorithm,
      reason: 'Invalid base64 signature payload',
    };
  }

  for (const sig of device.signatures) {
    try {
      const publicKey = crypto.createPublicKey(sig.publicKey);
      const isValid = crypto.verify(
        'sha256',
        challengeBuffer,
        publicKey,
        signatureBuffer
      );

      if (isValid) {
        await prisma.device.update({
          where: { id: device.id },
          data: { lastSeenAt: new Date() },
        });

        return {
          verified: true,
          deviceId: device.id,
          algorithm: sig.algorithm,
        };
      }
    } catch {
      // Try next active public key if verification throws due to key/format mismatch
      continue;
    }
  }

  return {
    verified: false,
    deviceId: device.id,
    algorithm: device.signatures[0].algorithm,
    reason:
      'Signature verification failed against registered active public keys (note: verification failure is a risk signal, not standalone proof of fraud)',
  };
}

export async function getDeviceActivity(deviceId: string) {
  const device = await prisma.device.findUnique({
    where: { id: deviceId },
    include: {
      customer: {
        select: { id: true, externalId: true, fullName: true, email: true },
      },
      signatures: {
        where: { isActive: true },
        orderBy: { registeredAt: 'desc' },
      },
    },
  });

  if (!device) {
    throw new ApiError(404, 'Device not found');
  }

  const [transactions, sessions] = await Promise.all([
    prisma.transaction.findMany({
      where: { deviceId },
      include: {
        customer: {
          select: { id: true, externalId: true, fullName: true, email: true },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: 30,
    }),
    prisma.customerSession.findMany({
      where: { deviceId },
      include: {
        customer: {
          select: { id: true, externalId: true, fullName: true, email: true },
        },
      },
      orderBy: { startedAt: 'desc' },
      take: 30,
    }),
  ]);

  const customerMap = new Map<
    string,
    { id: string; externalId: string; fullName: string; email: string }
  >();
  customerMap.set(device.customer.id, device.customer);
  for (const tx of transactions) {
    customerMap.set(tx.customer.id, tx.customer);
  }
  for (const session of sessions) {
    customerMap.set(session.customer.id, session.customer);
  }

  return {
    device,
    customersSeen: Array.from(customerMap.values()),
    transactions,
    sessions,
  };
}

export async function getCrossCustomerDeviceClusters() {
  const [devices, sharedRels] = await Promise.all([
    prisma.device.findMany({
      include: {
        customer: {
          select: {
            id: true,
            externalId: true,
            fullName: true,
            riskScore: true,
            riskLevel: true,
            isFlagged: true,
          },
        },
        signatures: {
          where: { isActive: true },
          select: { id: true, algorithm: true, registeredAt: true },
        },
        _count: { select: { transactions: true, sessions: true } },
      },
      orderBy: { lastSeenAt: 'desc' },
      take: 100,
    }),
    prisma.accountRelationship.findMany({
      where: { relationshipType: 'SHARED_DEVICE' },
      include: {
        sourceCustomer: {
          select: { id: true, externalId: true, fullName: true, riskScore: true, riskLevel: true },
        },
        targetCustomer: {
          select: { id: true, externalId: true, fullName: true, riskScore: true, riskLevel: true },
        },
      },
    }),
  ]);

  const deviceProfiles = devices.map((d) => {
    const linkedFromEdges = sharedRels
      .filter((r) => r.sharedAttribute === d.fingerprintHash)
      .flatMap((r) => [r.sourceCustomer, r.targetCustomer]);
    const uniqueLinkedCustomers = Array.from(
      new Map(
        [d.customer, ...linkedFromEdges].map((c) => [c.id, c])
      ).values()
    );
    const hasCryptoIdentity = d.signatures.length > 0;
    const reputationScore = Math.max(
      0,
      Math.min(
        100,
        (d.isTrusted ? 85 : 40) +
          (hasCryptoIdentity ? 15 : -10) -
          (uniqueLinkedCustomers.length > 1 ? 35 : 0)
      )
    );

    return {
      deviceId: d.id,
      fingerprintHash: d.fingerprintHash,
      deviceName: d.deviceName,
      os: d.os,
      browser: d.browser,
      isTrusted: d.isTrusted,
      hasCryptographicIdentity: hasCryptoIdentity,
      cryptographicAlgorithm: d.signatures[0]?.algorithm ?? null,
      identityModeNote: hasCryptoIdentity
        ? 'Hardware/browser ECDSA P-256 public key registered (cryptographic device identity verified independently of browser fingerprint).'
        : 'Browser/device metadata reference only — NOT cryptographic identity.',
      reputationScore,
      reuseDetected: uniqueLinkedCustomers.length > 1,
      linkedCustomerCount: uniqueLinkedCustomers.length,
      linkedCustomers: uniqueLinkedCustomers,
      transactionCount: d._count.transactions,
      sessionCount: d._count.sessions,
      firstSeenAt: d.firstSeenAt.toISOString(),
      lastSeenAt: d.lastSeenAt.toISOString(),
    };
  });

  const sharedFingerprintClusters = Array.from(
    sharedRels.reduce((map, rel) => {
      const existing = map.get(rel.sharedAttribute) ?? {
        fingerprintHash: rel.sharedAttribute,
        confidenceScore: rel.confidenceScore,
        customers: new Map<string, { id: string; externalId: string; fullName: string; riskScore: number; riskLevel: string }>(),
      };
      existing.customers.set(rel.sourceCustomer.id, rel.sourceCustomer);
      existing.customers.set(rel.targetCustomer.id, rel.targetCustomer);
      map.set(rel.sharedAttribute, existing);
      return map;
    }, new Map<string, { fingerprintHash: string; confidenceScore: number; customers: Map<string, { id: string; externalId: string; fullName: string; riskScore: number; riskLevel: string }> }>())
    .values()
  ).map((c) => ({
    fingerprintHash: c.fingerprintHash,
    confidenceScore: c.confidenceScore,
    customerCount: c.customers.size,
    customers: Array.from(c.customers.values()),
  }));

  return {
    devices: deviceProfiles,
    sharedClusters: sharedFingerprintClusters,
    privacyAndSecurityNote:
      'Browser/device metadata and fingerprint references are distinct from Web Crypto ECDSA P-256 cryptographic device identity. No private keys are stored on the server.',
  };
}
