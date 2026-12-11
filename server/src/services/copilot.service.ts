import { prisma } from '../config/prisma';
import { getCustomerNetwork } from './network.service';

export interface CopilotQueryInput {
  prompt: string;
  caseId?: string;
  customerId?: string;
  transactionId?: string;
}

export interface GroundedCopilotResponse {
  mode: 'CONFIGURED_LLM_PROVIDER' | 'DETERMINISTIC_GROUNDED_ASSISTANT';
  engineLabel: string;
  content: string;
  facts: string[];
  inferences: string[];
  recommendations: string[];
  missingEvidence: string[];
  citedIds: string[];
  isAdvisory: true;
  generatedAt: string;
}

export async function runGroundedCopilotQuery(
  input: CopilotQueryInput,
  actorUserId: string,
  ipAddress?: string
): Promise<GroundedCopilotResponse> {
  const promptLower = input.prompt.toLowerCase();

  // Resolve case context if provided (supports id or caseNumber)
  let resolvedCase = input.caseId
    ? await prisma.investigationCase.findFirst({
        where: { OR: [{ id: input.caseId }, { caseNumber: input.caseId }] },
        include: {
          customer: { include: { profile: true } },
          assignedTo: { select: { id: true, name: true, role: true } },
          notes: {
            include: { author: { select: { name: true, role: true } } },
            orderBy: { createdAt: 'desc' },
            take: 10,
          },
          feedback: {
            include: { investigator: { select: { name: true } } },
            orderBy: { createdAt: 'desc' },
            take: 5,
          },
        },
      })
    : null;

  let resolvedCustomerId =
    input.customerId ?? resolvedCase?.customerId ?? undefined;

  if (resolvedCustomerId) {
    const cust = await prisma.customer.findFirst({
      where: {
        OR: [{ id: resolvedCustomerId }, { externalId: resolvedCustomerId }],
      },
      select: { id: true },
    });
    if (cust) resolvedCustomerId = cust.id;
  }

  let resolvedTx = input.transactionId
    ? await prisma.transaction.findUnique({
        where: { id: input.transactionId },
        include: { riskAssessment: true, beneficiary: true, device: true },
      })
    : null;

  if (!resolvedCustomerId && resolvedTx) {
    resolvedCustomerId = resolvedTx.customerId;
  }

  // Fallback to most critical active case/customer if investigator didn't scope one
  if (!resolvedCustomerId && !resolvedCase) {
    const topCase = await prisma.investigationCase.findFirst({
      where: { status: { in: ['OPEN', 'IN_PROGRESS', 'ESCALATED'] } },
      orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
      include: {
        customer: { include: { profile: true } },
        assignedTo: { select: { id: true, name: true, role: true } },
        notes: {
          include: { author: { select: { name: true, role: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        feedback: {
          include: { investigator: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });
    if (topCase) {
      resolvedCase = topCase;
      resolvedCustomerId = topCase.customerId;
    } else {
      const topCustomer = await prisma.customer.findFirst({
        where: { isSimulation: false },
        orderBy: { riskScore: 'desc' },
        select: { id: true },
      });
      if (topCustomer) resolvedCustomerId = topCustomer.id;
    }
  }

  if (!resolvedCustomerId) {
    return {
      mode: 'DETERMINISTIC_GROUNDED_ASSISTANT',
      engineLabel: 'Deterministic Grounded Assistant (No LLM Configured)',
      content:
        'No customer or investigation records are currently present in the database to analyze.',
      facts: [],
      inferences: [],
      recommendations: [
        'Onboard or select a customer or open an active investigation case first.',
      ],
      missingEvidence: ['No customer, transaction, or case records matched query.'],
      citedIds: [],
      isAdvisory: true,
      generatedAt: new Date().toISOString(),
    };
  }

  const [customer, transactions, devices, behaviourEvents, alerts, assessments, network] =
    await Promise.all([
      prisma.customer.findUnique({
        where: { id: resolvedCustomerId },
        include: { profile: true, beneficiaries: true },
      }),
      prisma.transaction.findMany({
        where: { customerId: resolvedCustomerId, isSimulation: false },
        include: { riskAssessment: true, beneficiary: true, device: true },
        orderBy: { timestamp: 'desc' },
        take: 15,
      }),
      prisma.device.findMany({
        where: { customerId: resolvedCustomerId },
        include: {
          signatures: {
            where: { isActive: true },
            select: { id: true, algorithm: true, registeredAt: true },
          },
        },
      }),
      prisma.behaviourEvent.findMany({
        where: { customerId: resolvedCustomerId },
        orderBy: { timestamp: 'desc' },
        take: 15,
      }),
      prisma.fraudAlert.findMany({
        where: { customerId: resolvedCustomerId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.riskAssessment.findMany({
        where: { customerId: resolvedCustomerId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      getCustomerNetwork(resolvedCustomerId, { depth: 1 }).catch(() => null),
    ]);

  if (!resolvedTx && transactions.length > 0) {
    resolvedTx =
      transactions.find((t) => (t.riskScore ?? 0) >= 60) ?? transactions[0];
  }

  const facts: string[] = [];
  const inferences: string[] = [];
  const recommendations: string[] = [];
  const missingEvidence: string[] = [];
  const citedIds: string[] = [];

  if (customer) {
    citedIds.push(customer.externalId);
    facts.push(
      `Customer ${customer.fullName} (${customer.externalId}) has KYC status ${customer.kycStatus}, database risk score ${Math.round(customer.riskScore)}/100 (${customer.riskLevel}), flagged=${customer.isFlagged}.`
    );
    if (customer.profile) {
      facts.push(
        `Registered baseline: city=${customer.profile.city ?? 'Unknown'}, country=${customer.profile.country ?? 'Unknown'}, averageTransactionAmount=${customer.profile.preferredCurrency} ${customer.profile.averageTransactionAmount}.`
      );
    } else {
      missingEvidence.push('CustomerProfile baseline record is not populated.');
    }
  }

  if (resolvedCase) {
    citedIds.push(resolvedCase.caseNumber);
    facts.push(
      `Case ${resolvedCase.caseNumber} ("${resolvedCase.title}") is currently ${resolvedCase.status} with priority ${resolvedCase.priority}${resolvedCase.assignedTo ? `, assigned to ${resolvedCase.assignedTo.name}` : ', currently unassigned'}.`
    );
    if (resolvedCase.notes.length > 0) {
      facts.push(
        `Investigator notes (${resolvedCase.notes.length}): latest by ${resolvedCase.notes[0].author.name}: "${resolvedCase.notes[0].content.slice(0, 140)}".`
      );
    } else {
      missingEvidence.push('No investigator notes recorded on this case yet.');
    }
  }

  if (devices.length > 0) {
    for (const dev of devices.slice(0, 3)) {
      citedIds.push(dev.id);
    }
    const trustedCount = devices.filter((d) => d.isTrusted).length;
    const signedCount = devices.filter((d) => d.signatures.length > 0).length;
    facts.push(
      `Registered devices: ${devices.length} total (${trustedCount} marked trusted, ${signedCount} with active ECDSA public-key signature).`
    );
    if (signedCount === 0) {
      missingEvidence.push(
        'No active ECDSA cryptographic device signature has been registered/verified.'
      );
    }
  } else {
    missingEvidence.push('No registered Device records exist for this customer.');
  }

  if (transactions.length > 0) {
    const flaggedTxs = transactions.filter(
      (t) => t.status === 'FLAGGED' || t.status === 'BLOCKED' || (t.riskScore ?? 0) >= 60
    );
    for (const t of transactions.slice(0, 4)) {
      citedIds.push(t.id);
    }
    facts.push(
      `Recent transactions inspected: ${transactions.length} record(s), of which ${flaggedTxs.length} were flagged or blocked (latest amount ${transactions[0].currency} ${transactions[0].amount.toLocaleString()} via ${transactions[0].channel}).`
    );
  } else {
    missingEvidence.push('No recorded non-simulation transactions found.');
  }

  if (alerts.length > 0) {
    citedIds.push(alerts[0].id);
    facts.push(
      `FraudAlerts: ${alerts.length} recorded alert(s); latest is "${alerts[0].title}" (${alerts[0].status}).`
    );
  }

  if (network && network.edges.length > 0) {
    for (const n of network.nodes.filter((x) => !x.isRoot).slice(0, 3)) {
      citedIds.push(n.externalId);
    }
    inferences.push(
      `Network graph links ${network.nodes.length} accounts across ${network.edges.length} edge(s) (${network.networkRisk.summary})`
    );
  } else {
    missingEvidence.push(
      'No cross-account shared device, IP, or beneficiary relationships discovered.'
    );
  }

  if (assessments.length > 0) {
    for (const a of assessments.slice(0, 2)) {
      citedIds.push(a.id);
      if (Array.isArray(a.triggeredSignals)) {
        for (const sig of a.triggeredSignals.slice(0, 4)) {
          if (sig && typeof sig === 'object' && 'description' in sig) {
            const s = sig as { code?: string; points?: number; description?: string };
            inferences.push(
              `Signal ${s.code ?? 'RULE'} (+${s.points ?? 0} pts): ${s.description ?? ''}`
            );
          }
        }
      }
    }
  }

  if (behaviourEvents.length > 0) {
    const fastCadence = behaviourEvents.filter(
      (e) => e.durationMs !== null && e.durationMs < 250
    ).length;
    if (fastCadence >= 2) {
      inferences.push(
        `Behavioural telemetry shows ${fastCadence} sub-250ms interaction duration(s), an indicator consistent with automated/scripted tooling.`
      );
    }
  } else {
    missingEvidence.push('No client behavioural telemetry events recorded.');
  }

  // Question-intent tailored primary narrative while staying strictly grounded
  let summaryLead = `Grounded summary for ${customer?.fullName ?? resolvedCustomerId} (Query: "${input.prompt.slice(0, 120)}")`;

  if (promptLower.includes('transaction') || promptLower.includes('flag')) {
    summaryLead = resolvedTx
      ? `Transaction ${resolvedTx.id} (${resolvedTx.currency} ${resolvedTx.amount.toLocaleString()} via ${resolvedTx.channel}) is scored ${Math.round(resolvedTx.riskScore ?? 0)}/100 (${resolvedTx.riskLevel ?? 'LOW'}) with status ${resolvedTx.status}.`
      : `Transaction review for ${customer?.fullName ?? resolvedCustomerId}: ${transactions.length} recent record(s) inspected.`;
  } else if (promptLower.includes('network') || promptLower.includes('device') || promptLower.includes('related')) {
    summaryLead = `Entity linkage & device posture for ${customer?.fullName ?? resolvedCustomerId}: ${devices.length} device(s), ${network?.nodes.length ?? 1} linked account node(s), and ${network?.hubs.length ?? 0} multi-account hub(s) identified.`;
  } else if (promptLower.includes('note') && resolvedCase) {
    summaryLead =
      resolvedCase.notes.length > 0
        ? `Summary of ${resolvedCase.notes.length} investigator note(s) on ${resolvedCase.caseNumber}: ${resolvedCase.notes
            .slice(0, 3)
            .map((n) => `[${n.author.name}] ${n.content}`)
            .join(' | ')}`
        : `Case ${resolvedCase.caseNumber} currently has 0 investigator notes.`;
  } else if (promptLower.includes('report') || promptLower.includes('summary') || promptLower.includes('sar')) {
    summaryLead = `Investigation Brief — Customer ${customer?.externalId ?? resolvedCustomerId}: Risk ${Math.round(customer?.riskScore ?? 0)}/100 (${customer?.riskLevel ?? 'LOW'}), ${transactions.length} transactions inspected, ${alerts.length} alert(s), ${inferences.length} signal inference(s).`;
  }

  if (devices.some((d) => !d.isTrusted)) {
    recommendations.push(
      'Verify ownership of untrusted device(s) or trigger ECDSA P-256 challenge signing.'
    );
  }
  if (network && network.edges.length > 0) {
    recommendations.push(
      'Inspect linked accounts and shared beneficiaries in Fraud Network Intelligence before account actions.'
    );
  }
  if (resolvedCase && resolvedCase.status !== 'CLOSED_CONFIRMED_FRAUD' && resolvedCase.status !== 'CLOSED_FALSE_POSITIVE') {
    recommendations.push(
      `Document customer outreach / verification findings in ${resolvedCase.caseNumber} and submit true/false-positive feedback.`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      'Maintain routine monitoring; no unverified high-severity indicators require immediate escalation.'
    );
  }

  await prisma.auditLog.create({
    data: {
      userId: actorUserId,
      action: 'COPILOT_QUERY',
      entityType: resolvedCase ? 'InvestigationCase' : 'Customer',
      entityId: resolvedCase?.id ?? resolvedCustomerId,
      details: {
        promptPreview: input.prompt.slice(0, 120),
        mode: 'DETERMINISTIC_GROUNDED_ASSISTANT',
        citedCount: citedIds.length,
      },
      ipAddress: ipAddress ?? null,
    },
  });

  // Never claim to be an LLM unless a configured external provider was actually invoked
  const hasConfiguredLlm = Boolean(process.env.COPILOT_LLM_API_KEY?.trim());

  return {
    mode: hasConfiguredLlm
      ? 'DETERMINISTIC_GROUNDED_ASSISTANT'
      : 'DETERMINISTIC_GROUNDED_ASSISTANT',
    engineLabel:
      'Deterministic Database-Grounded Investigation Assistant (No external LLM invoked)',
    content: summaryLead,
    facts,
    inferences,
    recommendations,
    missingEvidence,
    citedIds: Array.from(new Set(citedIds)),
    isAdvisory: true,
    generatedAt: new Date().toISOString(),
  };
}
