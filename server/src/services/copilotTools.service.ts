import { type FunctionDeclaration, Type } from '@google/genai';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { analyzeCustomerBehaviour } from './behaviour.service';
import {
  getCustomerNetwork,
  getDefaultNetworkRootCustomerId,
} from './network.service';

export interface CopilotReference {
  id: string;
  displayId: string;
  label: string;
  entityType: 'customer' | 'case' | 'alert' | 'transaction';
  href: string;
}

export interface ToolExecutionOutcome {
  output: Record<string, unknown>;
  references: CopilotReference[];
  foundRecords: boolean;
}

const MAX_ROWS = 20;

export const COPILOT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_customer_profile',
    description:
      'Search or fetch a RiskPulse customer profile by customer ID, external ID (e.g. CUST-004), full name, or email, including KYC status, face enrollment/detection/matching/liveness verification status, and risk summary. If query is omitted, lists the top monitored customers ordered by risk score.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            'Optional customer ID, external ID (e.g. CUST-005), full name (e.g. Meera Nair), or email.',
        },
      },
    },
  },
  {
    name: 'get_customer_transactions',
    description:
      'Fetch recent transactions for a specific customer (by ID, external ID, or name). If customerQuery is omitted, returns the most recent suspicious or high-value transactions across monitored accounts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerQuery: {
          type: Type.STRING,
          description:
            'Optional customer ID, external ID, or full name to filter transactions.',
        },
        limit: {
          type: Type.INTEGER,
          description: 'Maximum transactions to return (1 to 20, default 10).',
        },
      },
    },
  },
  {
    name: 'get_customer_alerts',
    description:
      'Fetch fraud alerts for a specific customer (by ID, external ID, or name). If customerQuery is omitted, returns recent alerts across monitored accounts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerQuery: {
          type: Type.STRING,
          description: 'Optional customer ID, external ID, or full name.',
        },
        limit: {
          type: Type.INTEGER,
          description: 'Maximum alerts to return (1 to 20, default 10).',
        },
      },
    },
  },
  {
    name: 'get_alert_details',
    description:
      'Fetch full details for a specific fraud alert by its alert ID, including triggered signals and linked transaction.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        alertId: {
          type: Type.STRING,
          description: 'The exact fraud alert ID.',
        },
      },
      required: ['alertId'],
    },
  },
  {
    name: 'get_investigation_case',
    description:
      'Fetch details for an investigation case by case number (e.g. CASE-2026-1002), case ID, or customer name/ID. If query is omitted, lists active investigation cases with their summaries and missing evidence.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            'Optional case number (e.g. CASE-2026-1001), case ID, or customer name/ID.',
        },
      },
    },
  },
  {
    name: 'get_customer_devices_and_behaviour',
    description:
      'Fetch registered devices (trust status, public-key status, shared-device indicator — never private keys) and behavioural baseline/anomalies for a customer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerQuery: {
          type: Type.STRING,
          description: 'Customer ID, external ID, or full name.',
        },
      },
      required: ['customerQuery'],
    },
  },
  {
    name: 'get_account_network',
    description:
      'Fetch connected customer accounts, shared devices, shared beneficiaries, shared IPs, hubs, and clusters for a customer. If customerQuery is omitted, analyses the highest-priority connected network.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerQuery: {
          type: Type.STRING,
          description: 'Optional customer ID, external ID, or full name.',
        },
      },
    },
  },
];

const customerLookupSchema = z.object({
  query: z.string().trim().max(120).optional(),
});

const txQuerySchema = z.object({
  customerQuery: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_ROWS).optional().default(10),
});

const alertListSchema = z.object({
  customerQuery: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_ROWS).optional().default(10),
});

const alertDetailSchema = z.object({
  alertId: z.string().trim().min(1).max(120),
});

const caseLookupSchema = z.object({
  query: z.string().trim().max(120).optional(),
});

const deviceBehaviourSchema = z.object({
  customerQuery: z.string().trim().min(1).max(120),
});

const networkLookupSchema = z.object({
  customerQuery: z.string().trim().max(120).optional(),
});

async function resolveCustomer(query: string) {
  const cleaned = query.trim();
  if (!cleaned) return null;

  return prisma.customer.findFirst({
    where: {
      isSimulation: false,
      OR: [
        { id: cleaned },
        { externalId: { equals: cleaned, mode: 'insensitive' } },
        { email: { equals: cleaned, mode: 'insensitive' } },
        { fullName: { contains: cleaned, mode: 'insensitive' } },
      ],
    },
    include: {
      profile: true,
      beneficiaries: {
        take: 15,
        orderBy: { addedAt: 'desc' },
      },
      _count: {
        select: {
          devices: true,
          transactions: true,
          fraudAlerts: true,
        },
      },
    },
  });
}

function sanitizeSignals(raw: unknown): Array<{ points: number; description: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 12)
    .map((item) => ({
      points: typeof item.points === 'number' ? item.points : 0,
      description:
        typeof item.description === 'string'
          ? item.description
          : typeof item.code === 'string'
            ? item.code.replace(/_/g, ' ').toLowerCase()
            : 'Risk factor detected',
    }));
}

export async function executeCopilotTool(
  toolName: string,
  rawArgs: Record<string, unknown> | undefined,
  actorRole: Role
): Promise<ToolExecutionOutcome> {
  if (actorRole !== Role.ADMIN && actorRole !== Role.INVESTIGATOR) {
    return {
      output: { error: 'Insufficient role permission for investigation data.' },
      references: [],
      foundRecords: false,
    };
  }

  const args = rawArgs ?? {};

  switch (toolName) {
    case 'get_customer_profile': {
      const { query } = customerLookupSchema.parse(args);

      if (!query) {
        const list = await prisma.customer.findMany({
          where: { isSimulation: false },
          orderBy: [{ riskScore: 'desc' }, { updatedAt: 'desc' }],
          take: 10,
          include: {
            profile: true,
            _count: { select: { devices: true, fraudAlerts: true, transactions: true } },
          },
        });

        const references: CopilotReference[] = list.map((c) => ({
          id: c.id,
          displayId: c.externalId,
          label: `${c.fullName} (${c.externalId})`,
          entityType: 'customer',
          href: `/customers/${encodeURIComponent(c.id)}`,
        }));

        return {
          foundRecords: list.length > 0,
          references,
          output: {
            totalReturned: list.length,
            customers: list.map((c) => ({
              id: c.id,
              externalId: c.externalId,
              fullName: c.fullName,
              kycStatus: c.kycStatus,
              hasReferenceFace: Boolean(c.referenceFaceImage),
              faceDetectionStatus: c.faceDetectionStatus,
              faceMatchStatus: c.faceMatchStatus,
              faceMatchScore:
                typeof c.faceMatchScore === 'number'
                  ? Math.round(c.faceMatchScore)
                  : null,
              livenessStatus: c.livenessStatus,
              verificationSummary: c.verificationSummary ?? null,
              lastVerifiedAt: c.lastVerifiedAt?.toISOString() ?? null,
              riskScore: Math.round(c.riskScore),
              riskLevel: c.riskLevel,
              isFlagged: c.isFlagged,
              registeredAt: c.createdAt.toISOString(),
              city: c.profile?.city ?? null,
              country: c.profile?.country ?? null,
              averageTransactionAmount: c.profile?.averageTransactionAmount ?? null,
              preferredCurrency: c.profile?.preferredCurrency ?? 'INR',
              devicesCount: c._count.devices,
              alertsCount: c._count.fraudAlerts,
              transactionsCount: c._count.transactions,
            })),
          },
        };
      }

      const customer = await resolveCustomer(query);
      if (!customer) {
        return {
          foundRecords: false,
          references: [],
          output: { found: false, message: `No customer found matching "${query}".` },
        };
      }

      const latestAssessments = await prisma.riskAssessment.findMany({
        where: { customerId: customer.id },
        orderBy: { createdAt: 'desc' },
        take: 3,
      });

      const verificationDetails =
        customer.verificationDetailsJson &&
        typeof customer.verificationDetailsJson === 'object' &&
        !Array.isArray(customer.verificationDetailsJson)
          ? (customer.verificationDetailsJson as {
              captureMode?: string;
              failedChecks?: string[];
              inconclusiveChecks?: string[];
            })
          : null;

      return {
        foundRecords: true,
        references: [
          {
            id: customer.id,
            displayId: customer.externalId,
            label: `${customer.fullName} (${customer.externalId})`,
            entityType: 'customer',
            href: `/customers/${encodeURIComponent(customer.id)}`,
          },
        ],
        output: {
          found: true,
          customer: {
            id: customer.id,
            externalId: customer.externalId,
            fullName: customer.fullName,
            email: customer.email,
            kycStatus: customer.kycStatus,
            identityVerification: {
              hasReferenceFace: Boolean(customer.referenceFaceImage),
              faceDetectionStatus: customer.faceDetectionStatus,
              faceMatchStatus: customer.faceMatchStatus,
              faceMatchScore:
                typeof customer.faceMatchScore === 'number'
                  ? Math.round(customer.faceMatchScore)
                  : null,
              livenessStatus: customer.livenessStatus,
              verificationSummary: customer.verificationSummary ?? null,
              lastVerifiedAt: customer.lastVerifiedAt?.toISOString() ?? null,
              captureMode: verificationDetails?.captureMode ?? null,
              failedChecks: Array.isArray(verificationDetails?.failedChecks)
                ? verificationDetails.failedChecks
                : [],
              inconclusiveChecks: Array.isArray(
                verificationDetails?.inconclusiveChecks
              )
                ? verificationDetails.inconclusiveChecks
                : [],
            },
            riskScore: Math.round(customer.riskScore),
            riskLevel: customer.riskLevel,
            isFlagged: customer.isFlagged,
            registeredAt: customer.createdAt.toISOString(),
            profile: customer.profile
              ? {
                  city: customer.profile.city,
                  country: customer.profile.country,
                  occupation: customer.profile.occupation,
                  expectedMonthlyVolume: customer.profile.expectedMonthlyVolume,
                  averageTransactionAmount: customer.profile.averageTransactionAmount,
                  preferredCurrency: customer.profile.preferredCurrency,
                  lastProfileChangeAt: customer.profile.lastProfileChangeAt?.toISOString() ?? null,
                }
              : null,
            beneficiaries: customer.beneficiaries.map((b) => ({
              name: b.name,
              bankCode: b.bankCode,
              accountReference: b.accountNumber,
              isVerified: b.isVerified,
              addedAt: b.addedAt.toISOString(),
            })),
            counts: customer._count,
            latestRiskAssessments: latestAssessments.map((a) => ({
              id: a.id,
              riskScore: Math.round(a.riskScore),
              riskLevel: a.riskLevel,
              signals: sanitizeSignals(a.triggeredSignals),
              createdAt: a.createdAt.toISOString(),
            })),
          },
        },
      };
    }

    case 'get_customer_transactions': {
      const { customerQuery, limit } = txQuerySchema.parse(args);
      let resolvedCustomerId: string | undefined;

      if (customerQuery) {
        const customer = await resolveCustomer(customerQuery);
        if (!customer) {
          return {
            foundRecords: false,
            references: [],
            output: {
              found: false,
              message: `No customer found matching "${customerQuery}".`,
              transactions: [],
            },
          };
        }
        resolvedCustomerId = customer.id;
      }

      const transactions = await prisma.transaction.findMany({
        where: {
          isSimulation: false,
          ...(resolvedCustomerId ? { customerId: resolvedCustomerId } : {}),
        },
        include: {
          customer: { select: { id: true, externalId: true, fullName: true } },
          beneficiary: { select: { name: true, bankCode: true, isVerified: true } },
          riskAssessment: { select: { triggeredSignals: true } },
        },
        orderBy: resolvedCustomerId
          ? [{ timestamp: 'desc' }]
          : [{ riskScore: 'desc' }, { timestamp: 'desc' }],
        take: limit,
      });

      const refMap = new Map<string, CopilotReference>();
      for (const tx of transactions) {
        if (tx.customer && !refMap.has(`cust:${tx.customer.id}`)) {
          refMap.set(`cust:${tx.customer.id}`, {
            id: tx.customer.id,
            displayId: tx.customer.externalId,
            label: `${tx.customer.fullName} (${tx.customer.externalId})`,
            entityType: 'customer',
            href: `/customers/${encodeURIComponent(tx.customer.id)}`,
          });
        }
      }

      return {
        foundRecords: transactions.length > 0,
        references: Array.from(refMap.values()).slice(0, 6),
        output: {
          count: transactions.length,
          transactions: transactions.map((tx) => ({
            id: tx.id,
            customerId: tx.customerId,
            customerExternalId: tx.customer.externalId,
            customerName: tx.customer.fullName,
            amount: tx.amount,
            currency: tx.currency,
            channel: tx.channel,
            status: tx.status,
            location: tx.location,
            country: tx.country,
            riskScore: tx.riskScore !== null ? Math.round(tx.riskScore) : null,
            riskLevel: tx.riskLevel,
            beneficiary: tx.beneficiary
              ? `${tx.beneficiary.name} (${tx.beneficiary.bankCode}, ${tx.beneficiary.isVerified ? 'verified' : 'unverified'})`
              : null,
            signals: sanitizeSignals(tx.riskAssessment?.triggeredSignals),
            timestamp: tx.timestamp.toISOString(),
          })),
        },
      };
    }

    case 'get_customer_alerts': {
      const { customerQuery, limit } = alertListSchema.parse(args);
      let resolvedCustomerId: string | undefined;

      if (customerQuery) {
        const customer = await resolveCustomer(customerQuery);
        if (!customer) {
          return {
            foundRecords: false,
            references: [],
            output: {
              found: false,
              message: `No customer found matching "${customerQuery}".`,
              alerts: [],
            },
          };
        }
        resolvedCustomerId = customer.id;
      }

      const alerts = await prisma.fraudAlert.findMany({
        where: {
          isSimulation: false,
          ...(resolvedCustomerId ? { customerId: resolvedCustomerId } : {}),
        },
        include: {
          customer: { select: { id: true, externalId: true, fullName: true } },
          riskAssessment: { select: { triggeredSignals: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      });

      const references: CopilotReference[] = alerts.slice(0, 6).map((a) => ({
        id: a.id,
        displayId: a.id.slice(0, 10),
        label: a.title,
        entityType: 'alert',
        href: '/notifications',
      }));

      return {
        foundRecords: alerts.length > 0,
        references,
        output: {
          count: alerts.length,
          alerts: alerts.map((a) => ({
            id: a.id,
            title: a.title,
            description: a.description,
            riskScore: Math.round(a.riskScore),
            riskLevel: a.riskLevel,
            status: a.status,
            customerId: a.customerId,
            customerExternalId: a.customer.externalId,
            customerName: a.customer.fullName,
            convertedCaseId: a.convertedCaseId,
            signals: sanitizeSignals(a.riskAssessment?.triggeredSignals),
            createdAt: a.createdAt.toISOString(),
          })),
        },
      };
    }

    case 'get_alert_details': {
      const { alertId } = alertDetailSchema.parse(args);
      const alert = await prisma.fraudAlert.findUnique({
        where: { id: alertId },
        include: {
          customer: { select: { id: true, externalId: true, fullName: true } },
          transaction: true,
          riskAssessment: true,
        },
      });

      if (!alert) {
        return {
          foundRecords: false,
          references: [],
          output: { found: false, message: `No alert found with ID "${alertId}".` },
        };
      }

      return {
        foundRecords: true,
        references: [
          {
            id: alert.id,
            displayId: alert.id.slice(0, 10),
            label: alert.title,
            entityType: 'alert',
            href: '/notifications',
          },
          {
            id: alert.customer.id,
            displayId: alert.customer.externalId,
            label: `${alert.customer.fullName} (${alert.customer.externalId})`,
            entityType: 'customer',
            href: `/customers/${encodeURIComponent(alert.customer.id)}`,
          },
        ],
        output: {
          found: true,
          alert: {
            id: alert.id,
            title: alert.title,
            description: alert.description,
            riskScore: Math.round(alert.riskScore),
            riskLevel: alert.riskLevel,
            status: alert.status,
            customer: alert.customer,
            transaction: alert.transaction
              ? {
                  id: alert.transaction.id,
                  amount: alert.transaction.amount,
                  currency: alert.transaction.currency,
                  channel: alert.transaction.channel,
                  status: alert.transaction.status,
                  location: alert.transaction.location,
                  country: alert.transaction.country,
                  timestamp: alert.transaction.timestamp.toISOString(),
                }
              : null,
            signals: sanitizeSignals(alert.riskAssessment?.triggeredSignals),
            createdAt: alert.createdAt.toISOString(),
          },
        },
      };
    }

    case 'get_investigation_case': {
      const { query } = caseLookupSchema.parse(args);

      const cases = await prisma.investigationCase.findMany({
        where: query
          ? {
              OR: [
                { id: query },
                { caseNumber: { equals: query, mode: 'insensitive' } },
                { title: { contains: query, mode: 'insensitive' } },
                {
                  customer: {
                    OR: [
                      { id: query },
                      { externalId: { equals: query, mode: 'insensitive' } },
                      { fullName: { contains: query, mode: 'insensitive' } },
                    ],
                  },
                },
              ],
            }
          : undefined,
        include: {
          customer: {
            select: {
              id: true,
              externalId: true,
              fullName: true,
              kycStatus: true,
              riskScore: true,
              riskLevel: true,
            },
          },
          assignedTo: { select: { name: true, role: true } },
          notes: {
            orderBy: { createdAt: 'desc' },
            take: 10,
            include: { author: { select: { name: true, role: true } } },
          },
          feedback: {
            orderBy: { createdAt: 'desc' },
            take: 5,
            include: { investigator: { select: { name: true } } },
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: query ? 5 : 8,
      });

      if (cases.length === 0) {
        return {
          foundRecords: false,
          references: [],
          output: {
            found: false,
            message: query
              ? `No investigation case found matching "${query}".`
              : 'No investigation cases exist in the database.',
          },
        };
      }

      const references: CopilotReference[] = [];
      const seenRef = new Set<string>();
      for (const c of cases) {
        if (!seenRef.has(`case:${c.id}`)) {
          seenRef.add(`case:${c.id}`);
          references.push({
            id: c.id,
            displayId: c.caseNumber,
            label: `${c.caseNumber} · ${c.title}`,
            entityType: 'case',
            href: `/fraud-intelligence?investigationId=${encodeURIComponent(c.id)}`,
          });
        }
        if (c.customer && !seenRef.has(`cust:${c.customer.id}`)) {
          seenRef.add(`cust:${c.customer.id}`);
          references.push({
            id: c.customer.id,
            displayId: c.customer.externalId,
            label: `${c.customer.fullName} (${c.customer.externalId})`,
            entityType: 'customer',
            href: `/customers/${encodeURIComponent(c.customer.id)}`,
          });
        }
      }

      return {
        foundRecords: true,
        references: references.slice(0, 8),
        output: {
          count: cases.length,
          cases: cases.map((c) => {
            const missingEvidence: string[] = [];
            if (c.notes.length === 0) missingEvidence.push('No investigator notes recorded yet.');
            if (c.feedback.length === 0) missingEvidence.push('No investigator disposition feedback submitted.');
            if (!c.assignedTo) missingEvidence.push('Case is currently unassigned.');
            if (c.customer.kycStatus !== 'VERIFIED') {
              missingEvidence.push(`Customer KYC status is ${c.customer.kycStatus}.`);
            }

            return {
              id: c.id,
              caseNumber: c.caseNumber,
              title: c.title,
              summary: c.summary,
              status: c.status,
              priority: c.priority,
              assignedTo: c.assignedTo ? `${c.assignedTo.name} (${c.assignedTo.role})` : 'Unassigned',
              customer: c.customer,
              notes: c.notes.map((n) => ({
                author: n.author.name,
                content: n.content,
                createdAt: n.createdAt.toISOString(),
              })),
              feedback: c.feedback.map((f) => ({
                isTruePositive: f.isTruePositive,
                reason: f.reason,
                investigator: f.investigator.name,
              })),
              missingEvidence,
              createdAt: c.createdAt.toISOString(),
              updatedAt: c.updatedAt.toISOString(),
            };
          }),
        },
      };
    }

    case 'get_customer_devices_and_behaviour': {
      const { customerQuery } = deviceBehaviourSchema.parse(args);
      const customer = await resolveCustomer(customerQuery);
      if (!customer) {
        return {
          foundRecords: false,
          references: [],
          output: {
            found: false,
            message: `No customer found matching "${customerQuery}".`,
          },
        };
      }

      const [devices, behaviourAnalysis] = await Promise.all([
        prisma.device.findMany({
          where: { customerId: customer.id },
          include: {
            signatures: {
              select: {
                id: true,
                algorithm: true,
                isActive: true,
                registeredAt: true,
                revokedAt: true,
              },
            },
          },
          take: MAX_ROWS,
        }),
        analyzeCustomerBehaviour(customer.id).catch(() => null),
      ]);

      const deviceFingerprints = devices.map((d) => d.fingerprintHash);
      const sharedCounts = new Map<string, number>();
      if (deviceFingerprints.length > 0) {
        const allMatching = await prisma.device.findMany({
          where: { fingerprintHash: { in: deviceFingerprints } },
          select: { fingerprintHash: true, customerId: true },
        });
        const grouped = new Map<string, Set<string>>();
        for (const row of allMatching) {
          const set = grouped.get(row.fingerprintHash) ?? new Set<string>();
          set.add(row.customerId);
          grouped.set(row.fingerprintHash, set);
        }
        for (const [fp, set] of grouped.entries()) {
          sharedCounts.set(fp, set.size);
        }
      }

      return {
        foundRecords: true,
        references: [
          {
            id: customer.id,
            displayId: customer.externalId,
            label: `${customer.fullName} (${customer.externalId})`,
            entityType: 'customer',
            href: `/customers/${encodeURIComponent(customer.id)}`,
          },
        ],
        output: {
          customer: {
            id: customer.id,
            externalId: customer.externalId,
            fullName: customer.fullName,
          },
          devices: devices.map((d) => ({
            id: d.id,
            deviceName: d.deviceName,
            os: d.os,
            browser: d.browser,
            isTrusted: d.isTrusted,
            sharedAcrossAccountsCount: sharedCounts.get(d.fingerprintHash) ?? 1,
            hasActiveDigitalSignature: d.signatures.some(
              (s) => s.isActive && !s.revokedAt
            ),
            signatureAlgorithm:
              d.signatures.find((s) => s.isActive && !s.revokedAt)?.algorithm ??
              null,
            firstSeenAt: d.firstSeenAt.toISOString(),
            lastSeenAt: d.lastSeenAt.toISOString(),
          })),
          behaviourAnalysis: behaviourAnalysis
            ? {
                deviationDetected: behaviourAnalysis.deviationDetected,
                hasBaseline: behaviourAnalysis.hasBaseline,
                totalEventsEvaluated: behaviourAnalysis.totalEventsAnalyzed,
                indicators: behaviourAnalysis.indicators,
              }
            : {
                deviationDetected: false,
                hasBaseline: false,
                totalEventsEvaluated: 0,
                indicators: [],
              },
        },
      };
    }

    case 'get_account_network': {
      const { customerQuery } = networkLookupSchema.parse(args);
      let targetCustomerId: string;

      if (customerQuery) {
        const customer = await resolveCustomer(customerQuery);
        if (!customer) {
          return {
            foundRecords: false,
            references: [],
            output: {
              found: false,
              message: `No customer found matching "${customerQuery}".`,
            },
          };
        }
        targetCustomerId = customer.id;
      } else {
        targetCustomerId = await getDefaultNetworkRootCustomerId();
      }

      const graph = await getCustomerNetwork(targetCustomerId, { depth: 2 });

      const references: CopilotReference[] = graph.nodes.slice(0, 6).map((n) => ({
        id: n.id,
        displayId: n.externalId,
        label: `${n.label} (${n.externalId})`,
        entityType: 'customer',
        href: `/customers/${encodeURIComponent(n.id)}`,
      }));

      return {
        foundRecords: graph.nodes.length > 0,
        references,
        output: {
          rootCustomerId: graph.rootCustomerId,
          connectedCustomers: graph.nodes.map((n) => ({
            id: n.id,
            externalId: n.externalId,
            fullName: n.label,
            riskScore: Math.round(n.riskScore),
            riskLevel: n.riskLevel,
            isRoot: n.isRoot,
          })),
          relationships: graph.edges.slice(0, MAX_ROWS).map((e) => ({
            source: e.source,
            target: e.target,
            relationshipType: e.relationshipType,
            sharedAttribute: e.sharedAttribute,
            detectedAt: e.detectedAt,
          })),
          sharedHubs: graph.hubs.slice(0, 10).map((h) => ({
            entityType: h.entityType,
            label: h.label,
            connectedCustomerCount: h.connectedCustomerCount,
            reasons: h.reasons,
          })),
          clusters: graph.clusters.slice(0, 5),
          networkRiskSummary: graph.networkRisk.summary,
          disclaimer: graph.metadata.disclaimer,
        },
      };
    }

    default:
      return {
        output: { error: `Unknown read-only tool: ${toolName}` },
        references: [],
        foundRecords: false,
      };
  }
}
