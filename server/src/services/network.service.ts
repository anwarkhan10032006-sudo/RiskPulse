import { RiskLevel } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';

export type NetworkGraphEntityType =
  | 'customer'
  | 'device'
  | 'ip'
  | 'beneficiary'
  | 'transaction';

export interface NetworkNode {
  id: string;
  externalId: string;
  label: string;
  email: string;
  riskScore: number;
  riskLevel: RiskLevel;
  isFlagged: boolean;
  isRoot: boolean;
  entityType?: NetworkGraphEntityType;
}

export interface NetworkEntityNode {
  id: string;
  entityType: NetworkGraphEntityType;
  label: string;
  sublabel?: string;
  riskScore: number;
  riskLevel: RiskLevel;
  customerId?: string;
  externalId?: string;
  isRoot?: boolean;
  isHub?: boolean;
  degree: number;
  attributes: Record<string, unknown>;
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

export interface NetworkClusterSummary {
  clusterId: string;
  label: string;
  memberCustomerIds: string[];
  memberCount: number;
  sharedAttributes: string[];
  independentSignalTypes: string[];
  combinedRiskScore: number;
  riskLevel: RiskLevel;
  explanation: string;
}

export interface NetworkHubSummary {
  hubId: string;
  entityType: Exclude<NetworkGraphEntityType, 'transaction'>;
  label: string;
  connectedCustomerCount: number;
  connectedCustomerIds: string[];
  riskScore: number;
  reasons: string[];
}

export interface NodeInspectorDetail {
  nodeId: string;
  entityType: NetworkGraphEntityType;
  title: string;
  subtitle: string;
  score: number;
  firstSeen?: string;
  lastSeen?: string;
  devices: Array<{
    id: string;
    fingerprintHash: string;
    deviceName: string | null;
    os: string | null;
    browser: string | null;
    isTrusted: boolean;
    firstSeenAt: string;
    lastSeenAt: string;
  }>;
  identities: Array<{
    id: string;
    externalId: string;
    fullName: string;
    email: string;
    riskScore: number;
    riskLevel: RiskLevel;
  }>;
  ipAddresses: Array<{ ip: string; occurrences: number; countries: string[] }>;
  geoPoints: Array<{ location: string; country: string; timestamp: string }>;
  events: Array<{
    id: string;
    timestamp: string;
    title: string;
    category: string;
    score: number;
    transactionId?: string;
  }>;
}

export interface CustomerNetworkGraph {
  rootCustomerId: string;
  depth: number;
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  entityNodes: NetworkEntityNode[];
  entityEdges: NetworkEdge[];
  clusters: NetworkClusterSummary[];
  hubs: NetworkHubSummary[];
  nodeDetails: Record<string, NodeInspectorDetail>;
  networkRisk: {
    suspicionScore: number;
    riskLevel: RiskLevel;
    independentSignalsCount: number;
    summary: string;
  };
  metadata: {
    nodeCount: number;
    edgeCount: number;
    entityNodeCount: number;
    entityEdgeCount: number;
    clusterCount: number;
    hubCount: number;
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

function scoreToRiskLevel(score: number): RiskLevel {
  if (score >= 80) return RiskLevel.CRITICAL;
  if (score >= 60) return RiskLevel.HIGH;
  if (score >= 30) return RiskLevel.MEDIUM;
  return RiskLevel.LOW;
}

export async function getDefaultNetworkRootCustomerId(): Promise<string> {
  const priorityCustomer = await prisma.customer.findFirst({
    where: {
      isSimulation: false,
      OR: [
        { sourceRelationships: { some: {} } },
        { targetRelationships: { some: {} } },
        { isFlagged: true },
      ],
    },
    orderBy: [{ riskScore: 'desc' }, { updatedAt: 'desc' }],
    select: { id: true },
  });

  if (priorityCustomer) return priorityCustomer.id;

  const fallback = await prisma.customer.findFirst({
    where: { isSimulation: false },
    orderBy: { riskScore: 'desc' },
    select: { id: true },
  });

  if (!fallback) {
    throw new ApiError(404, 'No customers available for network analysis');
  }

  return fallback.id;
}

export async function getCustomerNetwork(
  customerId: string,
  options: { depth?: number; expandCustomerIds?: string[] } = {}
): Promise<CustomerNetworkGraph> {
  const depth = Math.min(2, Math.max(1, options.depth ?? 1));
  const rootCustomer = await prisma.customer.findFirst({
    where: { OR: [{ id: customerId }, { externalId: customerId }] },
    select: customerNodeSelect,
  });

  if (!rootCustomer) {
    throw new ApiError(404, 'Customer not found');
  }

  const resolvedRootId = rootCustomer.id;
  const nodesMap = new Map<string, NetworkNode>();
  const edgesMap = new Map<string, NetworkEdge>();

  const addCustomerNode = (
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
    const existing = nodesMap.get(c.id);
    if (!existing) {
      nodesMap.set(c.id, {
        id: c.id,
        externalId: c.externalId,
        label: c.fullName,
        email: c.email,
        riskScore: c.riskScore,
        riskLevel: c.riskLevel,
        isFlagged: c.isFlagged,
        isRoot,
        entityType: 'customer',
      });
    } else if (isRoot) {
      existing.isRoot = true;
    }
  };

  addCustomerNode(rootCustomer, true);

  const visitedSeeds = new Set<string>();
  const frontierQueue: string[] = [resolvedRootId, ...(options.expandCustomerIds ?? [])];

  const expandOneCustomer = async (seedId: string) => {
    if (visitedSeeds.has(seedId)) return;
    visitedSeeds.add(seedId);

    const seedCustomer = await prisma.customer.findUnique({
      where: { id: seedId },
      select: customerNodeSelect,
    });
    if (!seedCustomer) return;
    addCustomerNode(seedCustomer, seedId === resolvedRootId);

    const storedRelationships = await prisma.accountRelationship.findMany({
      where: {
        OR: [{ sourceCustomerId: seedId }, { targetCustomerId: seedId }],
      },
      include: {
        sourceCustomer: { select: customerNodeSelect },
        targetCustomer: { select: customerNodeSelect },
      },
    });

    for (const rel of storedRelationships) {
      addCustomerNode(rel.sourceCustomer, rel.sourceCustomerId === resolvedRootId);
      addCustomerNode(rel.targetCustomer, rel.targetCustomerId === resolvedRootId);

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

    const [seedDevices, seedTransactions, seedSessions, seedBeneficiaries] =
      await Promise.all([
        prisma.device.findMany({
          where: { customerId: seedId },
          select: { id: true, fingerprintHash: true },
        }),
        prisma.transaction.findMany({
          where: { customerId: seedId },
          select: { ipAddress: true, deviceId: true },
          take: 100,
        }),
        prisma.customerSession.findMany({
          where: { customerId: seedId },
          select: { ipAddress: true, deviceId: true },
          take: 100,
        }),
        prisma.beneficiary.findMany({
          where: { customerId: seedId },
          select: { accountNumber: true },
        }),
      ]);

    const deviceIds = Array.from(
      new Set([
        ...seedDevices.map((d) => d.id),
        ...seedTransactions
          .map((t) => t.deviceId)
          .filter((v): v is string => Boolean(v)),
        ...seedSessions
          .map((s) => s.deviceId)
          .filter((v): v is string => Boolean(v)),
      ])
    );

    const ipAddresses = Array.from(
      new Set([
        ...seedTransactions
          .map((t) => t.ipAddress?.trim())
          .filter((v): v is string => Boolean(v)),
        ...seedSessions
          .map((s) => s.ipAddress?.trim())
          .filter((v): v is string => Boolean(v)),
      ])
    );

    const beneficiaryAccounts = Array.from(
      new Set(seedBeneficiaries.map((b) => b.accountNumber.trim()).filter(Boolean))
    );

    const nowIso = new Date().toISOString();

    if (deviceIds.length > 0) {
      const [deviceOwners, sharedDeviceTxs, sharedDeviceSessions] =
        await Promise.all([
          prisma.device.findMany({
            where: { id: { in: deviceIds }, customerId: { not: seedId } },
            include: { customer: { select: customerNodeSelect } },
          }),
          prisma.transaction.findMany({
            where: { deviceId: { in: deviceIds }, customerId: { not: seedId } },
            include: {
              customer: { select: customerNodeSelect },
              device: { select: { fingerprintHash: true } },
            },
            take: 100,
          }),
          prisma.customerSession.findMany({
            where: { deviceId: { in: deviceIds }, customerId: { not: seedId } },
            include: {
              customer: { select: customerNodeSelect },
              device: { select: { fingerprintHash: true } },
            },
            take: 100,
          }),
        ]);

      for (const d of deviceOwners) {
        addCustomerNode(d.customer);
        const edgeKey = `DYNAMIC:${seedId}:${d.customerId}:SHARED_DEVICE:${d.fingerprintHash}`;
        if (!edgesMap.has(edgeKey)) {
          edgesMap.set(edgeKey, {
            id: edgeKey,
            source: seedId,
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
        addCustomerNode(tx.customer);
        const attr = tx.device?.fingerprintHash ?? tx.deviceId ?? 'unknown';
        const edgeKey = `DYNAMIC:${seedId}:${tx.customerId}:SHARED_DEVICE:${attr}`;
        if (!edgesMap.has(edgeKey)) {
          edgesMap.set(edgeKey, {
            id: edgeKey,
            source: seedId,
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
        addCustomerNode(sess.customer);
        const attr = sess.device?.fingerprintHash ?? sess.deviceId ?? 'unknown';
        const edgeKey = `DYNAMIC:${seedId}:${sess.customerId}:SHARED_DEVICE:${attr}`;
        if (!edgesMap.has(edgeKey)) {
          edgesMap.set(edgeKey, {
            id: edgeKey,
            source: seedId,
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

    if (ipAddresses.length > 0) {
      const [sharedIpTxs, sharedIpSessions] = await Promise.all([
        prisma.transaction.findMany({
          where: { ipAddress: { in: ipAddresses }, customerId: { not: seedId } },
          include: { customer: { select: customerNodeSelect } },
          take: 100,
        }),
        prisma.customerSession.findMany({
          where: { ipAddress: { in: ipAddresses }, customerId: { not: seedId } },
          include: { customer: { select: customerNodeSelect } },
          take: 100,
        }),
      ]);

      for (const item of [...sharedIpTxs, ...sharedIpSessions]) {
        if (!item.ipAddress) continue;
        addCustomerNode(item.customer);
        const edgeKey = `DYNAMIC:${seedId}:${item.customerId}:SHARED_IP:${item.ipAddress}`;
        if (!edgesMap.has(edgeKey)) {
          edgesMap.set(edgeKey, {
            id: edgeKey,
            source: seedId,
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

    if (beneficiaryAccounts.length > 0) {
      const sharedBeneficiaries = await prisma.beneficiary.findMany({
        where: {
          accountNumber: { in: beneficiaryAccounts },
          customerId: { not: seedId },
        },
        include: { customer: { select: customerNodeSelect } },
        take: 100,
      });

      for (const b of sharedBeneficiaries) {
        addCustomerNode(b.customer);
        const edgeKey = `DYNAMIC:${seedId}:${b.customerId}:SHARED_BENEFICIARY:${b.accountNumber}`;
        if (!edgesMap.has(edgeKey)) {
          edgesMap.set(edgeKey, {
            id: edgeKey,
            source: seedId,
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
  };

  for (const seedId of frontierQueue) {
    await expandOneCustomer(seedId);
  }

  if (depth >= 2) {
    const hop1CustomerIds = Array.from(nodesMap.keys()).slice(0, 12);
    for (const cid of hop1CustomerIds) {
      await expandOneCustomer(cid);
    }
  }

  const nodes = Array.from(nodesMap.values());
  const edges = Array.from(edgesMap.values());
  const allCustomerIds = nodes.map((n) => n.id);

  // Build rich multi-entity graph & NodeDetails for Group-IB style split inspector
  const [devices, beneficiaries, transactions, sessions, behaviourEvents, alerts] =
    await Promise.all([
      prisma.device.findMany({
        where: { customerId: { in: allCustomerIds } },
        orderBy: { lastSeenAt: 'desc' },
      }),
      prisma.beneficiary.findMany({
        where: { customerId: { in: allCustomerIds } },
        orderBy: { addedAt: 'desc' },
      }),
      prisma.transaction.findMany({
        where: { customerId: { in: allCustomerIds } },
        include: {
          beneficiary: true,
          device: { select: { id: true, fingerprintHash: true } },
          riskAssessment: true,
        },
        orderBy: { timestamp: 'desc' },
        take: 120,
      }),
      prisma.customerSession.findMany({
        where: { customerId: { in: allCustomerIds } },
        orderBy: { startedAt: 'desc' },
        take: 80,
      }),
      prisma.behaviourEvent.findMany({
        where: { customerId: { in: allCustomerIds } },
        orderBy: { timestamp: 'desc' },
        take: 100,
      }),
      prisma.fraudAlert.findMany({
        where: { customerId: { in: allCustomerIds } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

  const entityNodesMap = new Map<string, NetworkEntityNode>();
  const entityEdgesMap = new Map<string, NetworkEdge>();
  const degreeCounter = new Map<string, number>();

  const bumpDegree = (id: string) => {
    degreeCounter.set(id, (degreeCounter.get(id) ?? 0) + 1);
  };

  const addEntityEdge = (edge: NetworkEdge) => {
    const key = `${edge.source}->${edge.target}:${edge.relationshipType}:${edge.sharedAttribute}`;
    if (!entityEdgesMap.has(key)) {
      entityEdgesMap.set(key, edge);
      bumpDegree(edge.source);
      bumpDegree(edge.target);
    }
  };

  for (const c of nodes) {
    entityNodesMap.set(c.id, {
      id: c.id,
      entityType: 'customer',
      label: c.label,
      sublabel: c.externalId,
      riskScore: c.riskScore,
      riskLevel: c.riskLevel,
      customerId: c.id,
      externalId: c.externalId,
      isRoot: c.isRoot,
      degree: 0,
      attributes: {
        email: c.email,
        isFlagged: c.isFlagged,
      },
    });
  }

  for (const e of edges) {
    addEntityEdge(e);
  }

  // Group devices by fingerprintHash or deviceId so shared attributes create natural hubs
  const deviceHubCustomers = new Map<string, Set<string>>();
  for (const dev of devices) {
    const nodeId = `DEV:${dev.fingerprintHash}`;
    const set = deviceHubCustomers.get(nodeId) ?? new Set<string>();
    set.add(dev.customerId);
    deviceHubCustomers.set(nodeId, set);

    if (!entityNodesMap.has(nodeId)) {
      entityNodesMap.set(nodeId, {
        id: nodeId,
        entityType: 'device',
        label: dev.deviceName ?? dev.fingerprintHash.slice(0, 14),
        sublabel: [dev.os, dev.browser].filter(Boolean).join(' · ') || 'Device',
        riskScore: dev.isTrusted ? 20 : 65,
        riskLevel: dev.isTrusted ? RiskLevel.LOW : RiskLevel.HIGH,
        degree: 0,
        attributes: {
          deviceId: dev.id,
          fingerprintHash: dev.fingerprintHash,
          os: dev.os,
          browser: dev.browser,
          isTrusted: dev.isTrusted,
          firstSeenAt: dev.firstSeenAt.toISOString(),
          lastSeenAt: dev.lastSeenAt.toISOString(),
        },
      });
    }

    addEntityEdge({
      id: `ENT-DEV:${dev.customerId}:${dev.id}`,
      source: dev.customerId,
      target: nodeId,
      relationshipType: 'USES_DEVICE',
      sharedAttribute: dev.fingerprintHash,
      confidenceScore: 0.9,
      origin: 'DYNAMIC',
      detectedAt: dev.lastSeenAt.toISOString(),
    });
  }

  // Also link customers referenced on stored/dynamic SHARED_DEVICE edges to their matching device hub
  for (const e of edges.filter((edge) => edge.relationshipType === 'SHARED_DEVICE')) {
    const devNodeId = `DEV:${e.sharedAttribute}`;
    if (!entityNodesMap.has(devNodeId)) {
      entityNodesMap.set(devNodeId, {
        id: devNodeId,
        entityType: 'device',
        label: e.sharedAttribute.slice(0, 18),
        sublabel: 'Shared Device Fingerprint',
        riskScore: 78,
        riskLevel: RiskLevel.HIGH,
        degree: 0,
        attributes: { fingerprintHash: e.sharedAttribute, isTrusted: false },
      });
    }
    for (const cid of [e.source, e.target]) {
      const set = deviceHubCustomers.get(devNodeId) ?? new Set<string>();
      set.add(cid);
      deviceHubCustomers.set(devNodeId, set);
      addEntityEdge({
        id: `HUB-DEV:${cid}:${e.sharedAttribute}`,
        source: cid,
        target: devNodeId,
        relationshipType: 'USES_DEVICE',
        sharedAttribute: e.sharedAttribute,
        confidenceScore: e.confidenceScore,
        origin: e.origin,
        detectedAt: e.detectedAt,
      });
    }
  }

  const ipHubCustomers = new Map<string, Set<string>>();
  for (const item of [...transactions, ...sessions]) {
    const ip = item.ipAddress?.trim();
    if (!ip) continue;
    const nodeId = `IP:${ip}`;
    const set = ipHubCustomers.get(nodeId) ?? new Set<string>();
    set.add(item.customerId);
    ipHubCustomers.set(nodeId, set);

    if (!entityNodesMap.has(nodeId)) {
      entityNodesMap.set(nodeId, {
        id: nodeId,
        entityType: 'ip',
        label: ip,
        sublabel: 'country' in item && item.country ? `${item.location ?? ''} ${item.country}`.trim() : 'Network IP',
        riskScore: 45,
        riskLevel: RiskLevel.MEDIUM,
        degree: 0,
        attributes: { ipAddress: ip },
      });
    }

    addEntityEdge({
      id: `ENT-IP:${item.customerId}:${ip}`,
      source: item.customerId,
      target: nodeId,
      relationshipType: 'OBSERVED_IP',
      sharedAttribute: ip,
      confidenceScore: 0.65,
      origin: 'DYNAMIC',
      detectedAt:
        ('timestamp' in item ? item.timestamp : item.startedAt).toISOString(),
    });
  }

  const benHubCustomers = new Map<string, Set<string>>();
  for (const ben of beneficiaries) {
    const nodeId = `BEN:${ben.accountNumber}`;
    const set = benHubCustomers.get(nodeId) ?? new Set<string>();
    set.add(ben.customerId);
    benHubCustomers.set(nodeId, set);

    if (!entityNodesMap.has(nodeId)) {
      entityNodesMap.set(nodeId, {
        id: nodeId,
        entityType: 'beneficiary',
        label: ben.name,
        sublabel: `${ben.bankCode} · ${ben.accountNumber}`,
        riskScore: ben.isVerified ? 25 : 70,
        riskLevel: ben.isVerified ? RiskLevel.LOW : RiskLevel.HIGH,
        degree: 0,
        attributes: {
          accountNumber: ben.accountNumber,
          bankCode: ben.bankCode,
          isVerified: ben.isVerified,
          addedAt: ben.addedAt.toISOString(),
        },
      });
    }

    addEntityEdge({
      id: `ENT-BEN:${ben.customerId}:${ben.accountNumber}`,
      source: ben.customerId,
      target: nodeId,
      relationshipType: 'HAS_BENEFICIARY',
      sharedAttribute: ben.accountNumber,
      confidenceScore: 0.8,
      origin: 'DYNAMIC',
      detectedAt: ben.addedAt.toISOString(),
    });
  }

  // Include top suspicious / recent transactions linking customer -> beneficiary (or key tx nodes)
  const keyTransactions = transactions
    .filter((t) => (t.riskScore ?? 0) >= 50 || t.status === 'FLAGGED' || t.status === 'BLOCKED')
    .slice(0, 12);

  for (const tx of keyTransactions) {
    const txNodeId = `TX:${tx.id}`;
    const txScore = Math.round(tx.riskScore ?? 0);
    entityNodesMap.set(txNodeId, {
      id: txNodeId,
      entityType: 'transaction',
      label: `${tx.currency} ${tx.amount.toLocaleString()}`,
      sublabel: `${tx.channel} · ${tx.status}`,
      riskScore: txScore,
      riskLevel: tx.riskLevel ?? scoreToRiskLevel(txScore),
      customerId: tx.customerId,
      degree: 0,
      attributes: {
        transactionId: tx.id,
        amount: tx.amount,
        currency: tx.currency,
        channel: tx.channel,
        status: tx.status,
        location: tx.location,
        country: tx.country,
        timestamp: tx.timestamp.toISOString(),
      },
    });

    addEntityEdge({
      id: `ENT-TX:${tx.customerId}:${tx.id}`,
      source: tx.customerId,
      target: txNodeId,
      relationshipType: 'INITIATED_TX',
      sharedAttribute: tx.channel,
      confidenceScore: 0.95,
      origin: 'DYNAMIC',
      detectedAt: tx.timestamp.toISOString(),
    });

    if (tx.beneficiary) {
      addEntityEdge({
        id: `ENT-TX-BEN:${tx.id}:${tx.beneficiary.accountNumber}`,
        source: txNodeId,
        target: `BEN:${tx.beneficiary.accountNumber}`,
        relationshipType: 'FUNDS_TO',
        sharedAttribute: tx.beneficiary.accountNumber,
        confidenceScore: 0.95,
        origin: 'DYNAMIC',
        detectedAt: tx.timestamp.toISOString(),
      });
    }
  }

  // Compute suspicious hubs (shared across >= 2 customers)
  const hubs: NetworkHubSummary[] = [];

  for (const [nodeId, custSet] of deviceHubCustomers.entries()) {
    if (custSet.size >= 2) {
      const entity = entityNodesMap.get(nodeId);
      if (entity) {
        entity.isHub = true;
        entity.riskScore = Math.max(entity.riskScore, 80);
        entity.riskLevel = scoreToRiskLevel(entity.riskScore);
        hubs.push({
          hubId: nodeId,
          entityType: 'device',
          label: `${entity.label} (Shared Device)`,
          connectedCustomerCount: custSet.size,
          connectedCustomerIds: Array.from(custSet),
          riskScore: entity.riskScore,
          reasons: [
            `Observed across ${custSet.size} distinct customer accounts — multi-account device overlap requires identity verification.`,
          ],
        });
      }
    }
  }

  for (const [nodeId, custSet] of ipHubCustomers.entries()) {
    if (custSet.size >= 2) {
      const entity = entityNodesMap.get(nodeId);
      if (entity) {
        entity.isHub = true;
        entity.riskScore = Math.max(entity.riskScore, 68);
        entity.riskLevel = scoreToRiskLevel(entity.riskScore);
        hubs.push({
          hubId: nodeId,
          entityType: 'ip',
          label: `${entity.label} (Shared IP)`,
          connectedCustomerCount: custSet.size,
          connectedCustomerIds: Array.from(custSet),
          riskScore: entity.riskScore,
          reasons: [
            `Used across ${custSet.size} accounts — indicator only; verify against NAT/VPN vs coordinated access.`,
          ],
        });
      }
    }
  }

  for (const [nodeId, custSet] of benHubCustomers.entries()) {
    if (custSet.size >= 2) {
      const entity = entityNodesMap.get(nodeId);
      if (entity) {
        entity.isHub = true;
        entity.riskScore = Math.max(entity.riskScore, 76);
        entity.riskLevel = scoreToRiskLevel(entity.riskScore);
        hubs.push({
          hubId: nodeId,
          entityType: 'beneficiary',
          label: `${entity.label} (Shared Beneficiary)`,
          connectedCustomerCount: custSet.size,
          connectedCustomerIds: Array.from(custSet),
          riskScore: entity.riskScore,
          reasons: [
            `Receives transfers from ${custSet.size} unrelated sender accounts — candidate aggregation / fan-in point.`,
          ],
        });
      }
    }
  }

  hubs.sort((a, b) => b.connectedCustomerCount - a.connectedCustomerCount || b.riskScore - a.riskScore);

  for (const [nodeId, entity] of entityNodesMap.entries()) {
    entity.degree = degreeCounter.get(nodeId) ?? 0;
  }

  // Community / Cluster detection via connected components on customer graph
  const adjacency = new Map<string, Set<string>>();
  for (const c of nodes) adjacency.set(c.id, new Set());
  for (const e of edges) {
    adjacency.get(e.source)?.add(e.target);
    adjacency.get(e.target)?.add(e.source);
  }

  const visitedComp = new Set<string>();
  const clusters: NetworkClusterSummary[] = [];
  let clusterIdx = 1;

  for (const c of nodes) {
    if (visitedComp.has(c.id)) continue;
    const component: string[] = [];
    const stack = [c.id];
    visitedComp.add(c.id);
    while (stack.length > 0) {
      const cur = stack.pop()!;
      component.push(cur);
      for (const next of adjacency.get(cur) ?? []) {
        if (!visitedComp.has(next)) {
          visitedComp.add(next);
          stack.push(next);
        }
      }
    }

    const compSet = new Set(component);
    const compEdges = edges.filter(
      (e) => compSet.has(e.source) && compSet.has(e.target)
    );
    const signalTypes = Array.from(new Set(compEdges.map((e) => e.relationshipType)));
    const sharedAttrs = Array.from(new Set(compEdges.map((e) => e.sharedAttribute))).slice(0, 6);
    const memberRiskScores = component.map((id) => nodesMap.get(id)?.riskScore ?? 0);
    const avgRisk =
      memberRiskScores.reduce((acc, s) => acc + s, 0) / Math.max(memberRiskScores.length, 1);
    const combinedRisk = Math.min(
      100,
      Math.round(avgRisk + Math.min(25, signalTypes.length * 8 + (component.length > 1 ? 10 : 0)))
    );

    clusters.push({
      clusterId: `CLUSTER-${String(clusterIdx++).padStart(2, '0')}`,
      label:
        component.length > 1
          ? `Connected Cluster (${component.length} accounts)`
          : `Isolated Account (${c.externalId})`,
      memberCustomerIds: component,
      memberCount: component.length,
      sharedAttributes: sharedAttrs,
      independentSignalTypes: signalTypes,
      combinedRiskScore: combinedRisk,
      riskLevel: scoreToRiskLevel(combinedRisk),
      explanation:
        signalTypes.length >= 2
          ? `Multiple independent correlation signals (${signalTypes.join(', ')}) connect ${component.length} accounts.`
          : signalTypes.length === 1
            ? `Single correlation type (${signalTypes[0]}) observed across ${component.length} accounts — corroborate with transaction or behavioural evidence before escalating.`
            : 'No multi-account linkage edges discovered around this customer.',
    });
  }

  // Node inspector details dictionary matching Group-IB split view
  const nodeDetails: Record<string, NodeInspectorDetail> = {};
  for (const node of entityNodesMap.values()) {
    const scopeCustomerIds =
      node.customerId
        ? [node.customerId]
        : hubs.find((h) => h.hubId === node.id)?.connectedCustomerIds ??
          Array.from(
            new Set(
              Array.from(entityEdgesMap.values())
                .filter((e) => e.source === node.id || e.target === node.id)
                .flatMap((e) => [e.source, e.target])
                .filter((id) => nodesMap.has(id))
            )
          );

    const relDevices = devices.filter((d) => scopeCustomerIds.includes(d.customerId));
    const relTxs = transactions.filter((t) => scopeCustomerIds.includes(t.customerId));
    const relSessions = sessions.filter((s) => scopeCustomerIds.includes(s.customerId));
    const relBehaviours = behaviourEvents.filter((b) => scopeCustomerIds.includes(b.customerId));
    const relAlerts = alerts.filter((a) => scopeCustomerIds.includes(a.customerId));

    const ipStats = new Map<string, { occurrences: number; countries: Set<string> }>();
    for (const item of [...relTxs, ...relSessions]) {
      if (!item.ipAddress) continue;
      const entry = ipStats.get(item.ipAddress) ?? {
        occurrences: 0,
        countries: new Set<string>(),
      };
      entry.occurrences += 1;
      if ('country' in item && item.country) entry.countries.add(item.country);
      ipStats.set(item.ipAddress, entry);
    }

    const events: NodeInspectorDetail['events'] = [
      ...relAlerts.map((a) => ({
        id: a.id,
        timestamp: a.createdAt.toISOString(),
        title: a.title,
        category: `Alert · ${a.status}`,
        score: Math.round(a.riskScore),
        transactionId: a.transactionId ?? undefined,
      })),
      ...relTxs.map((t) => ({
        id: t.id,
        timestamp: t.timestamp.toISOString(),
        title: `${t.channel} ${t.currency} ${t.amount.toLocaleString()} (${t.status})`,
        category: 'Transaction',
        score: Math.round(t.riskScore ?? 0),
        transactionId: t.id,
      })),
      ...relBehaviours.slice(0, 15).map((b) => ({
        id: b.id,
        timestamp: b.timestamp.toISOString(),
        title: `${b.eventType} (${b.actionCategory})`,
        category: 'Behaviour Telemetry',
        score: b.durationMs !== null && b.durationMs < 250 ? 35 : 0,
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    nodeDetails[node.id] = {
      nodeId: node.id,
      entityType: node.entityType,
      title: node.label,
      subtitle: node.sublabel ?? node.entityType,
      score: Math.round(node.riskScore),
      firstSeen: events[events.length - 1]?.timestamp,
      lastSeen: events[0]?.timestamp,
      devices: relDevices.map((d) => ({
        id: d.id,
        fingerprintHash: d.fingerprintHash,
        deviceName: d.deviceName,
        os: d.os,
        browser: d.browser,
        isTrusted: d.isTrusted,
        firstSeenAt: d.firstSeenAt.toISOString(),
        lastSeenAt: d.lastSeenAt.toISOString(),
      })),
      identities: scopeCustomerIds
        .map((cid) => nodesMap.get(cid))
        .filter((c): c is NetworkNode => Boolean(c))
        .map((c) => ({
          id: c.id,
          externalId: c.externalId,
          fullName: c.label,
          email: c.email,
          riskScore: c.riskScore,
          riskLevel: c.riskLevel,
        })),
      ipAddresses: Array.from(ipStats.entries()).map(([ip, stat]) => ({
        ip,
        occurrences: stat.occurrences,
        countries: Array.from(stat.countries),
      })),
      geoPoints: relTxs
        .filter((t) => t.location || t.country)
        .slice(0, 20)
        .map((t) => ({
          location: t.location ?? 'Unknown city',
          country: t.country ?? 'Unknown country',
          timestamp: t.timestamp.toISOString(),
        })),
      events: events.slice(0, 35),
    };
  }

  const independentSignalCategories = new Set(edges.map((e) => e.relationshipType));
  const multiSignalFactor = independentSignalCategories.size * 14;
  const hubFactor = hubs.length * 10;
  const rootScore = rootCustomer.riskScore;
  const suspicionScore = Math.min(
    100,
    Math.round(rootScore * 0.65 + multiSignalFactor + hubFactor)
  );
  const networkRiskLevel = scoreToRiskLevel(suspicionScore);

  const entityNodes = Array.from(entityNodesMap.values());
  const entityEdges = Array.from(entityEdgesMap.values());

  return {
    rootCustomerId: resolvedRootId,
    depth,
    nodes,
    edges,
    entityNodes,
    entityEdges,
    clusters,
    hubs,
    nodeDetails,
    networkRisk: {
      suspicionScore,
      riskLevel: networkRiskLevel,
      independentSignalsCount: independentSignalCategories.size,
      summary:
        independentSignalCategories.size >= 2
          ? `Corroborated network risk (${suspicionScore}/100): ${nodes.length} linked accounts share ${independentSignalCategories.size} independent relationship categories (${Array.from(independentSignalCategories).join(', ')}).`
          : `Limited linkage evidence (${independentSignalCategories.size} signal category). Shared IP or device attributes alone are never sufficient proof of fraud.`,
    },
    metadata: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      entityNodeCount: entityNodes.length,
      entityEdgeCount: entityEdges.length,
      clusterCount: clusters.length,
      hubCount: hubs.length,
      isStandaloneProofOfFraud: false,
      disclaimer:
        'Shared devices, IP addresses, or beneficiaries are investigative indicators only and do NOT constitute standalone proof of fraud (e.g., family members, corporate networks, or shared household devices).',
    },
  };
}

export async function listNetworkHistory(customerId: string) {
  const resolved = await prisma.customer.findFirst({
    where: { OR: [{ id: customerId }, { externalId: customerId }] },
    select: { id: true },
  });
  if (!resolved) throw new ApiError(404, 'Customer not found');

  return prisma.networkInvestigationHistory.findMany({
    where: { rootCustomerId: resolved.id },
    include: {
      actorUser: { select: { id: true, name: true, email: true, role: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
}

export async function saveNetworkHistorySnapshot(
  customerId: string,
  actorUserId: string,
  input: { title?: string; summary?: string },
  ipAddress?: string
) {
  const graph = await getCustomerNetwork(customerId, { depth: 2 });

  return prisma.$transaction(async (tx) => {
    const history = await tx.networkInvestigationHistory.create({
      data: {
        rootCustomerId: graph.rootCustomerId,
        actorUserId,
        title:
          input.title?.trim() ||
          `Network Snapshot (${graph.metadata.nodeCount} accounts, ${graph.metadata.hubCount} hubs)`,
        summary: input.summary?.trim() || graph.networkRisk.summary,
        nodeCount: graph.metadata.entityNodeCount,
        edgeCount: graph.metadata.entityEdgeCount,
        clusterCount: graph.metadata.clusterCount,
        hubCount: graph.metadata.hubCount,
        suspicionScore: graph.networkRisk.suspicionScore,
        findings: {
          networkRisk: graph.networkRisk,
          hubs: graph.hubs,
          clusters: graph.clusters,
          disclaimer: graph.metadata.disclaimer,
        } as object,
      },
      include: {
        actorUser: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: 'NETWORK_SNAPSHOT_SAVED',
        entityType: 'NetworkInvestigationHistory',
        entityId: history.id,
        details: {
          rootCustomerId: graph.rootCustomerId,
          suspicionScore: graph.networkRisk.suspicionScore,
          nodeCount: graph.metadata.nodeCount,
        },
        ipAddress: ipAddress ?? null,
      },
    });

    return history;
  });
}

export async function buildNetworkExportReport(
  customerId: string,
  actorUserId: string,
  format: 'json' | 'csv',
  ipAddress?: string
) {
  const graph = await getCustomerNetwork(customerId, { depth: 2 });

  await prisma.auditLog.create({
    data: {
      userId: actorUserId,
      action: 'NETWORK_REPORT_EXPORTED',
      entityType: 'Customer',
      entityId: graph.rootCustomerId,
      details: {
        format,
        nodeCount: graph.metadata.entityNodeCount,
        edgeCount: graph.metadata.entityEdgeCount,
      },
      ipAddress: ipAddress ?? null,
    },
  });

  if (format === 'csv') {
    const header =
      'edgeId,source,target,relationshipType,sharedAttribute,confidenceScore,origin,detectedAt';
    const lines = graph.edges.map((e) =>
      [
        e.id,
        e.source,
        e.target,
        e.relationshipType,
        `"${e.sharedAttribute.replace(/"/g, '""')}"`,
        e.confidenceScore,
        e.origin,
        e.detectedAt,
      ].join(',')
    );
    return {
      mimeType: 'text/csv; charset=utf-8',
      filename: `riskpulse-network-${graph.rootCustomerId}.csv`,
      content: [header, ...lines].join('\n'),
    };
  }

  return {
    mimeType: 'application/json; charset=utf-8',
    filename: `riskpulse-network-${graph.rootCustomerId}.json`,
    content: JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        reportType: 'RiskPulse Fraud Network Intelligence Report',
        ...graph,
      },
      null,
      2
    ),
  };
}
