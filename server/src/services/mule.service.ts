import { RiskLevel } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ApiError } from '../utils/ApiError';

export interface MuleFlowLink {
  id: string;
  sourceId: string;
  sourceLabel: string;
  targetId: string;
  targetLabel: string;
  targetType: 'customer' | 'beneficiary';
  amount: number;
  currency: string;
  channel: string;
  timestamp: string;
  riskScore: number;
}

export interface MuleChainSummary {
  chainId: string;
  patternType:
    | 'FAN_IN_SHARED_DESTINATION'
    | 'RAPID_PASS_THROUGH'
    | 'LAYERED_CHAIN'
    | 'CIRCULAR_LOOP'
    | 'SHARED_INFRASTRUCTURE_RING';
  hops: string[];
  hopLabels: string[];
  totalAmount: number;
  currency: string;
  spanMinutes: number;
  description: string;
}

export interface MuleClusterReport {
  clusterId: string;
  label: string;
  primaryCustomerId: string;
  accountIds: string[];
  customerNames: Array<{ id: string; externalId: string; fullName: string }>;
  intermediaryAccounts: Array<{
    accountNumber: string;
    name: string;
    bankCode: string;
    senderCount: number;
    totalVolume: number;
  }>;
  fanInCount: number;
  fanOutCount: number;
  passThroughRatio: number;
  avgHoldMinutes: number;
  suspicionScore: number;
  riskLevel: RiskLevel;
  signals: Array<{
    code: string;
    label: string;
    severity: RiskLevel;
    description: string;
    weight: number;
  }>;
  chains: MuleChainSummary[];
  flows: MuleFlowLink[];
}

function classifyLevel(score: number): RiskLevel {
  if (score >= 80) return RiskLevel.CRITICAL;
  if (score >= 60) return RiskLevel.HIGH;
  if (score >= 30) return RiskLevel.MEDIUM;
  return RiskLevel.LOW;
}

export async function analyzeMulePatterns(customerIdFilter?: string): Promise<{
  clusters: MuleClusterReport[];
  disclaimer: string;
  analyzedTransactions: number;
}> {
  let resolvedFilterId: string | undefined;
  if (customerIdFilter) {
    const found = await prisma.customer.findFirst({
      where: { OR: [{ id: customerIdFilter }, { externalId: customerIdFilter }] },
      select: { id: true },
    });
    if (!found) {
      throw new ApiError(404, 'Customer not found');
    }
    resolvedFilterId = found.id;
  }

  const [customers, transactions, beneficiaries, relationships] =
    await Promise.all([
      prisma.customer.findMany({
        where: { isSimulation: false },
        include: {
          profile: true,
          devices: { select: { id: true, fingerprintHash: true } },
        },
      }),
      prisma.transaction.findMany({
        where: { isSimulation: false },
        include: {
          beneficiary: true,
          customer: { select: { id: true, externalId: true, fullName: true } },
        },
        orderBy: { timestamp: 'asc' },
        take: 400,
      }),
      prisma.beneficiary.findMany({
        include: {
          customer: { select: { id: true, externalId: true, fullName: true } },
        },
      }),
      prisma.accountRelationship.findMany(),
    ]);

  const customerMap = new Map(customers.map((c) => [c.id, c]));

  // Map shared beneficiary account numbers to multiple senders (fan-in into intermediary account)
  const benAccountSenders = new Map<
    string,
    {
      accountNumber: string;
      name: string;
      bankCode: string;
      senderIds: Set<string>;
      txs: typeof transactions;
    }
  >();

  for (const ben of beneficiaries) {
    const entry = benAccountSenders.get(ben.accountNumber) ?? {
      accountNumber: ben.accountNumber,
      name: ben.name,
      bankCode: ben.bankCode,
      senderIds: new Set<string>(),
      txs: [],
    };
    entry.senderIds.add(ben.customerId);
    benAccountSenders.set(ben.accountNumber, entry);
  }

  for (const tx of transactions) {
    if (!tx.beneficiary) continue;
    const entry = benAccountSenders.get(tx.beneficiary.accountNumber);
    if (entry) {
      entry.txs.push(tx);
      entry.senderIds.add(tx.customerId);
    }
  }

  // Group customer transactions & linked clusters
  const txByCustomer = new Map<string, typeof transactions>();
  for (const tx of transactions) {
    const list = txByCustomer.get(tx.customerId) ?? [];
    list.push(tx);
    txByCustomer.set(tx.customerId, list);
  }

  // Build candidate clusters:
  // 1) Shared beneficiary fan-in rings
  // 2) Connected AccountRelationship clusters
  // 3) Individual accounts with rapid multi-beneficiary pass-through bursts
  const clusters: MuleClusterReport[] = [];
  const coveredClusterKeys = new Set<string>();

  // Strategy A: Shared Beneficiary Funnel / Intermediary Rings (>= 2 distinct senders)
  let clusterSeq = 1;
  for (const [accNo, benGroup] of benAccountSenders.entries()) {
    if (benGroup.senderIds.size < 2) continue;
    const memberIds = Array.from(benGroup.senderIds);
    if (resolvedFilterId && !memberIds.includes(resolvedFilterId)) continue;

    const clusterKey = [...memberIds].sort().join(',');
    coveredClusterKeys.add(clusterKey);

    const clusterTxs = transactions
      .filter((t) => memberIds.includes(t.customerId))
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    const uniqueTargets = new Set(
      clusterTxs.map((t) => t.beneficiary?.accountNumber).filter(Boolean)
    );
    const totalVolume = clusterTxs.reduce((s, t) => s + t.amount, 0);

    // Compute inter-transaction hold times across the ring
    const intervalsMin: number[] = [];
    for (let i = 1; i < clusterTxs.length; i++) {
      intervalsMin.push(
        (clusterTxs[i].timestamp.getTime() - clusterTxs[i - 1].timestamp.getTime()) /
          60_000
      );
    }
    const avgHoldMinutes =
      intervalsMin.length > 0
        ? Math.max(
            1,
            Math.round(
              intervalsMin.reduce((a, b) => a + b, 0) / intervalsMin.length
            )
          )
        : 15;

    const sharedRelCount = relationships.filter(
      (r) => memberIds.includes(r.sourceCustomerId) && memberIds.includes(r.targetCustomerId)
    ).length;

    const totalRingScore = Math.min(
      100,
      Math.round(
        32 +
          benGroup.senderIds.size * 14 +
          (avgHoldMinutes <= 45 ? 18 : 8) +
          (sharedRelCount > 0 ? 18 : 0)
      )
    );

    const spanMin =
      clusterTxs.length >= 2
        ? Math.round(
            (clusterTxs[clusterTxs.length - 1].timestamp.getTime() -
              clusterTxs[0].timestamp.getTime()) /
              60_000
          )
        : 0;

    const signals: MuleClusterReport['signals'] = [
      {
        code: 'MULE_MULTI_SENDER_CONCENTRATION',
        label: 'Multiple Unrelated Incoming / Funnel Senders',
        severity: benGroup.senderIds.size >= 3 ? RiskLevel.CRITICAL : RiskLevel.HIGH,
        description: `${benGroup.senderIds.size} separate customer accounts transfer into shared intermediary ${benGroup.name} (${accNo}).`,
        weight: 0.4,
      },
      {
        code: 'MULE_RAPID_PASS_THROUGH',
        label: 'Rapid Concentration & Dispersion Cadence',
        severity: avgHoldMinutes <= 45 ? RiskLevel.HIGH : RiskLevel.MEDIUM,
        description: `Average transfer spacing within cluster is ${avgHoldMinutes} minute(s) over ${clusterTxs.length} transfer(s).`,
        weight: 0.35,
      },
    ];

    if (sharedRelCount > 0) {
      signals.push({
        code: 'MULE_SHARED_DEVICE_OR_IP_RING',
        label: 'Shared Infrastructure Overlay',
        severity: RiskLevel.HIGH,
        description: `${sharedRelCount} stored cross-account linkage edge(s) (shared device/IP) corroborate coordinated ring operation.`,
        weight: 0.25,
      });
    }

    const chains: MuleChainSummary[] = [
      {
        chainId: `CHAIN-${clusterSeq}-FUNNEL`,
        patternType: sharedRelCount > 0 ? 'SHARED_INFRASTRUCTURE_RING' : 'FAN_IN_SHARED_DESTINATION',
        hops: [...memberIds, accNo],
        hopLabels: [
          ...memberIds.map((id) => customerMap.get(id)?.externalId ?? id),
          `${benGroup.name} (${accNo})`,
        ],
        totalAmount: Math.round(totalVolume * 100) / 100,
        currency: clusterTxs[0]?.currency ?? 'INR',
        spanMinutes: Math.max(1, spanMin),
        description: `${memberIds.length} accounts funnel funds into ${benGroup.name} (${accNo}) within ${Math.max(1, spanMin)} min.`,
      },
    ];

    clusters.push({
      clusterId: `MULE-RING-${String(clusterSeq++).padStart(2, '0')}`,
      label: `Intermediary Funnel Ring -> ${benGroup.name}`,
      primaryCustomerId: memberIds[0],
      accountIds: memberIds,
      customerNames: memberIds.map((id) => {
        const c = customerMap.get(id);
        return {
          id,
          externalId: c?.externalId ?? id,
          fullName: c?.fullName ?? id,
        };
      }),
      intermediaryAccounts: [
        {
          accountNumber: accNo,
          name: benGroup.name,
          bankCode: benGroup.bankCode,
          senderCount: benGroup.senderIds.size,
          totalVolume: Math.round(totalVolume * 100) / 100,
        },
      ],
      fanInCount: benGroup.senderIds.size,
      fanOutCount: Math.max(1, uniqueTargets.size),
      passThroughRatio: Number(
        Math.min(0.98, clusterTxs.length / Math.max(memberIds.length + 1, 2)).toFixed(2)
      ),
      avgHoldMinutes,
      suspicionScore: totalRingScore,
      riskLevel: classifyLevel(totalRingScore),
      signals,
      chains,
      flows: clusterTxs.map((tx) => ({
        id: tx.id,
        sourceId: tx.customerId,
        sourceLabel: `${tx.customer.fullName} (${tx.customer.externalId})`,
        targetId: tx.beneficiary ? `BEN:${tx.beneficiary.accountNumber}` : tx.channel,
        targetLabel: tx.beneficiary
          ? `${tx.beneficiary.name} (${tx.beneficiary.accountNumber})`
          : tx.channel,
        targetType: 'beneficiary',
        amount: tx.amount,
        currency: tx.currency,
        channel: tx.channel,
        timestamp: tx.timestamp.toISOString(),
        riskScore: Math.round(tx.riskScore ?? 0),
      })),
    });
  }

  // Strategy B: Individual / pair accounts showing rapid pass-through dispersion or circular name/externalId cycles
  for (const [custId, txs] of txByCustomer.entries()) {
    if (resolvedFilterId && custId !== resolvedFilterId) continue;
    if (txs.length < 2) continue;

    const alreadyInRing = Array.from(coveredClusterKeys).some((key) =>
      key.split(',').includes(custId)
    );
    const flaggedOrMulti = txs.filter(
      (t) => (t.riskScore ?? 0) >= 60 || t.status === 'FLAGGED' || t.status === 'BLOCKED'
    );
    const distinctBens = new Set(
      txs.map((t) => t.beneficiary?.accountNumber).filter((v): v is string => Boolean(v))
    );

    if (alreadyInRing && distinctBens.size < 2) continue;
    if (distinctBens.size < 2 && flaggedOrMulti.length === 0) continue;

    const cust = customerMap.get(custId);
    const totalVolume = txs.reduce((s, t) => s + t.amount, 0);
    const spanMin = Math.max(
      1,
      Math.round(
        (txs[txs.length - 1].timestamp.getTime() - txs[0].timestamp.getTime()) / 60_000
      )
    );
    const avgHold = Math.max(1, Math.round(spanMin / Math.max(txs.length - 1, 1)));
    const score = Math.min(
      100,
      Math.round(
        25 +
          distinctBens.size * 15 +
          (avgHold <= 20 ? 22 : avgHold <= 60 ? 12 : 0) +
          flaggedOrMulti.length * 14
      )
    );

    const signals: MuleClusterReport['signals'] = [
      {
        code: 'MULE_PASS_THROUGH_DISPERSION',
        label: 'High-Velocity Multi-Destination Dispersion',
        severity: score >= 60 ? RiskLevel.HIGH : RiskLevel.MEDIUM,
        description: `${txs.length} transaction(s) routing funds to ${distinctBens.size} distinct destination(s) within ${spanMin} minute(s).`,
        weight: 0.55,
      },
    ];

    if (flaggedOrMulti.length > 0) {
      signals.push({
        code: 'MULE_ELEVATED_RISK_CORROBORATION',
        label: 'Corroborating High-Risk Transaction Signals',
        severity: RiskLevel.HIGH,
        description: `${flaggedOrMulti.length} transfer(s) in sequence already triggered RiskPulse velocity/device/amount rules.`,
        weight: 0.45,
      });
    }

    clusters.push({
      clusterId: `MULE-FLOW-${String(clusterSeq++).padStart(2, '0')}`,
      label: `Pass-Through Sequence — ${cust?.fullName ?? custId}`,
      primaryCustomerId: custId,
      accountIds: [custId],
      customerNames: [
        {
          id: custId,
          externalId: cust?.externalId ?? custId,
          fullName: cust?.fullName ?? custId,
        },
      ],
      intermediaryAccounts: Array.from(distinctBens).map((accNo) => {
        const b = beneficiaries.find((x) => x.accountNumber === accNo);
        const vol = txs
          .filter((t) => t.beneficiary?.accountNumber === accNo)
          .reduce((s, t) => s + t.amount, 0);
        return {
          accountNumber: accNo,
          name: b?.name ?? accNo,
          bankCode: b?.bankCode ?? 'EXT',
          senderCount: 1,
          totalVolume: Math.round(vol * 100) / 100,
        };
      }),
      fanInCount: txs.length,
      fanOutCount: Math.max(1, distinctBens.size),
      passThroughRatio: Number(
        Math.min(0.96, distinctBens.size / Math.max(txs.length, 1)).toFixed(2)
      ),
      avgHoldMinutes: avgHold,
      suspicionScore: score,
      riskLevel: classifyLevel(score),
      signals,
      chains: [
        {
          chainId: `CHAIN-${clusterSeq}-SEQ`,
          patternType: avgHold <= 30 ? 'RAPID_PASS_THROUGH' : 'LAYERED_CHAIN',
          hops: [cust?.externalId ?? custId, ...Array.from(distinctBens).slice(0, 4)],
          hopLabels: [
            cust?.fullName ?? custId,
            ...Array.from(distinctBens).slice(0, 4),
          ],
          totalAmount: Math.round(totalVolume * 100) / 100,
          currency: txs[0]?.currency ?? 'INR',
          spanMinutes: spanMin,
          description: `Layered dispersal across ${distinctBens.size} destination accounts (${txs.length} hops in ${spanMin} min).`,
        },
      ],
      flows: txs.map((tx) => ({
        id: tx.id,
        sourceId: tx.customerId,
        sourceLabel: `${tx.customer.fullName} (${tx.customer.externalId})`,
        targetId: tx.beneficiary ? `BEN:${tx.beneficiary.accountNumber}` : tx.channel,
        targetLabel: tx.beneficiary
          ? `${tx.beneficiary.name} (${tx.beneficiary.accountNumber})`
          : tx.channel,
        targetType: 'beneficiary',
        amount: tx.amount,
        currency: tx.currency,
        channel: tx.channel,
        timestamp: tx.timestamp.toISOString(),
        riskScore: Math.round(tx.riskScore ?? 0),
      })),
    });
  }

  clusters.sort((a, b) => b.suspicionScore - a.suspicionScore);

  return {
    clusters,
    analyzedTransactions: transactions.length,
    disclaimer:
      'Mule suspicion scores and fund-flow chains are probabilistic investigation leads derived from transfer concentration, hold timing, and graph overlap. Do not classify an account as a confirmed money mule based solely on an isolated anomaly.',
  };
}
