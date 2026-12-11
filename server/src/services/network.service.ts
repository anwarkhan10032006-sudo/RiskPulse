import { RiskLevel } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';

export interface NetworkNode {
  id: string;
  externalId: string;
  label: string;
  email: string;
  riskScore: number;
  riskLevel: RiskLevel;
  isFlagged: boolean;
  isRoot: boolean;
}

export interface NetworkEdge {
  id: string;
  source: string;
  target: string;
  relationshipType: string;
  sharedAttribute: string;
  confidenceScore: number;
  origin: 'STORED' | 'DYNAMIC';
  detectedAt: string;
}

export interface CustomerNetworkGraph {
  rootCustomerId: string;
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  metadata: {
    nodeCount: number;
    edgeCount: number;
    isStandaloneProofOfFraud: false;
    disclaimer: string;
  };
}

const customerNodeSelect = {
  id: true,
  externalId: true,
  fullName: true,
  email: true,
  riskScore: true,
  riskLevel: true,
  isFlagged: true,
} as const;

export async function getCustomerNetwork(
  customerId: string
): Promise<CustomerNetworkGraph> {
  const rootCustomer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: customerNodeSelect,
  });

  if (!rootCustomer) {
    throw new ApiError(404, 'Customer not found');
  }

  const nodesMap = new Map<string, NetworkNode>();
  const edgesMap = new Map<string, NetworkEdge>();

  const addNode = (
    c: {
      id: string;
      externalId: string;
      fullName: string;
      email: string;
      riskScore: number;
      riskLevel: RiskLevel;
      isFlagged: boolean;
    },
    isRoot = false
  ) => {
    if (!nodesMap.has(c.id)) {
      nodesMap.set(c.id, {
        id: c.id,
        externalId: c.externalId,
        label: c.fullName,
        email: c.email,
        riskScore: c.riskScore,
        riskLevel: c.riskLevel,
        isFlagged: c.isFlagged,
        isRoot,
      });
    }
  };

  addNode(rootCustomer, true);

  // 1. Stored AccountRelationship rows
  const storedRelationships = await prisma.accountRelationship.findMany({
    where: {
      OR: [{ sourceCustomerId: customerId }, { targetCustomerId: customerId }],
    },
    include: {
      sourceCustomer: { select: customerNodeSelect },
      targetCustomer: { select: customerNodeSelect },
    },
  });

  for (const rel of storedRelationships) {
    addNode(rel.sourceCustomer, rel.sourceCustomerId === customerId);
    addNode(rel.targetCustomer, rel.targetCustomerId === customerId);

    const edgeKey = `STORED:${rel.sourceCustomerId}:${rel.targetCustomerId}:${rel.relationshipType}:${rel.sharedAttribute}`;
    if (!edgesMap.has(edgeKey)) {
      edgesMap.set(edgeKey, {
        id: rel.id,
        source: rel.sourceCustomerId,
        target: rel.targetCustomerId,
        relationshipType: rel.relationshipType,
        sharedAttribute: rel.sharedAttribute,
        confidenceScore: rel.confidenceScore,
        origin: 'STORED',
        detectedAt: rel.detectedAt.toISOString(),
      });
    }
  }

  // 2. Gather root customer's devices, IPs, and beneficiary accounts
  const [rootDevices, rootTransactions, rootSessions, rootBeneficiaries] =
    await Promise.all([
      prisma.device.findMany({
        where: { customerId },
        select: { id: true, fingerprintHash: true },
      }),
      prisma.transaction.findMany({
        where: { customerId },
        select: { ipAddress: true, deviceId: true },
        take: 100,
      }),
      prisma.customerSession.findMany({
        where: { customerId },
        select: { ipAddress: true, deviceId: true },
        take: 100,
      }),
      prisma.beneficiary.findMany({
        where: { customerId },
        select: { accountNumber: true },
      }),
    ]);

  const deviceIds = Array.from(
    new Set([
      ...rootDevices.map((d) => d.id),
      ...rootTransactions
        .map((t) => t.deviceId)
        .filter((v): v is string => Boolean(v)),
      ...rootSessions
        .map((s) => s.deviceId)
        .filter((v): v is string => Boolean(v)),
    ])
  );

  const ipAddresses = Array.from(
    new Set([
      ...rootTransactions
        .map((t) => t.ipAddress?.trim())
        .filter((v): v is string => Boolean(v)),
      ...rootSessions
        .map((s) => s.ipAddress?.trim())
        .filter((v): v is string => Boolean(v)),
    ])
  );

  const beneficiaryAccounts = Array.from(
    new Set(rootBeneficiaries.map((b) => b.accountNumber.trim()).filter(Boolean))
  );

  const nowIso = new Date().toISOString();

  // 3. Dynamic shared devices (via transactions, sessions, or device ownership)
  if (deviceIds.length > 0) {
    const [deviceOwners, sharedDeviceTxs, sharedDeviceSessions] =
      await Promise.all([
        prisma.device.findMany({
          where: { id: { in: deviceIds }, customerId: { not: customerId } },
          include: { customer: { select: customerNodeSelect } },
        }),
        prisma.transaction.findMany({
          where: {
            deviceId: { in: deviceIds },
            customerId: { not: customerId },
          },
          include: {
            customer: { select: customerNodeSelect },
            device: { select: { fingerprintHash: true } },
          },
          take: 100,
        }),
        prisma.customerSession.findMany({
          where: {
            deviceId: { in: deviceIds },
            customerId: { not: customerId },
          },
          include: {
            customer: { select: customerNodeSelect },
            device: { select: { fingerprintHash: true } },
          },
          take: 100,
        }),
      ]);

    for (const d of deviceOwners) {
      addNode(d.customer);
      const edgeKey = `DYNAMIC:${customerId}:${d.customerId}:SHARED_DEVICE:${d.fingerprintHash}`;
      if (!edgesMap.has(edgeKey)) {
        edgesMap.set(edgeKey, {
          id: edgeKey,
          source: customerId,
          target: d.customerId,
          relationshipType: 'SHARED_DEVICE',
          sharedAttribute: d.fingerprintHash,
          confidenceScore: 0.85,
          origin: 'DYNAMIC',
          detectedAt: nowIso,
        });
      }
    }

    for (const tx of sharedDeviceTxs) {
      addNode(tx.customer);
      const attr = tx.device?.fingerprintHash ?? tx.deviceId ?? 'unknown';
      const edgeKey = `DYNAMIC:${customerId}:${tx.customerId}:SHARED_DEVICE:${attr}`;
      if (!edgesMap.has(edgeKey)) {
        edgesMap.set(edgeKey, {
          id: edgeKey,
          source: customerId,
          target: tx.customerId,
          relationshipType: 'SHARED_DEVICE',
          sharedAttribute: attr,
          confidenceScore: 0.85,
          origin: 'DYNAMIC',
          detectedAt: nowIso,
        });
      }
    }

    for (const sess of sharedDeviceSessions) {
      addNode(sess.customer);
      const attr = sess.device?.fingerprintHash ?? sess.deviceId ?? 'unknown';
      const edgeKey = `DYNAMIC:${customerId}:${sess.customerId}:SHARED_DEVICE:${attr}`;
      if (!edgesMap.has(edgeKey)) {
        edgesMap.set(edgeKey, {
          id: edgeKey,
          source: customerId,
          target: sess.customerId,
          relationshipType: 'SHARED_DEVICE',
          sharedAttribute: attr,
          confidenceScore: 0.8,
          origin: 'DYNAMIC',
          detectedAt: nowIso,
        });
      }
    }
  }

  // 4. Dynamic shared IP addresses
  if (ipAddresses.length > 0) {
    const [sharedIpTxs, sharedIpSessions] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          ipAddress: { in: ipAddresses },
          customerId: { not: customerId },
        },
        include: { customer: { select: customerNodeSelect } },
        take: 100,
      }),
      prisma.customerSession.findMany({
        where: {
          ipAddress: { in: ipAddresses },
          customerId: { not: customerId },
        },
        include: { customer: { select: customerNodeSelect } },
        take: 100,
      }),
    ]);

    for (const item of [...sharedIpTxs, ...sharedIpSessions]) {
      if (!item.ipAddress) continue;
      addNode(item.customer);
      const edgeKey = `DYNAMIC:${customerId}:${item.customerId}:SHARED_IP:${item.ipAddress}`;
      if (!edgesMap.has(edgeKey)) {
        edgesMap.set(edgeKey, {
          id: edgeKey,
          source: customerId,
          target: item.customerId,
          relationshipType: 'SHARED_IP',
          sharedAttribute: item.ipAddress,
          confidenceScore: 0.6,
          origin: 'DYNAMIC',
          detectedAt: nowIso,
        });
      }
    }
  }

  // 5. Dynamic shared Beneficiary account numbers
  if (beneficiaryAccounts.length > 0) {
    const sharedBeneficiaries = await prisma.beneficiary.findMany({
      where: {
        accountNumber: { in: beneficiaryAccounts },
        customerId: { not: customerId },
      },
      include: { customer: { select: customerNodeSelect } },
      take: 100,
    });

    for (const b of sharedBeneficiaries) {
      addNode(b.customer);
      const edgeKey = `DYNAMIC:${customerId}:${b.customerId}:SHARED_BENEFICIARY:${b.accountNumber}`;
      if (!edgesMap.has(edgeKey)) {
        edgesMap.set(edgeKey, {
          id: edgeKey,
          source: customerId,
          target: b.customerId,
          relationshipType: 'SHARED_BENEFICIARY',
          sharedAttribute: b.accountNumber,
          confidenceScore: 0.75,
          origin: 'DYNAMIC',
          detectedAt: nowIso,
        });
      }
    }
  }

  const nodes = Array.from(nodesMap.values());
  const edges = Array.from(edgesMap.values());

  return {
    rootCustomerId: customerId,
    nodes,
    edges,
    metadata: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      isStandaloneProofOfFraud: false,
      disclaimer:
        'Shared devices, IP addresses, or beneficiaries are investigative indicators only and do NOT constitute standalone proof of fraud (e.g., family members, corporate networks, or shared household devices).',
    },
  };
}
