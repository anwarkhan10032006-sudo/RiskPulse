import { KycStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ingestTransaction } from './transaction.service';

export type SimulationScenarioCode =
  | 'ACCOUNT_TAKEOVER'
  | 'COORDINATED_MULTI_ACCOUNT'
  | 'MONEY_MULE_CHAIN'
  | 'SUSPICIOUS_BENEFICIARY_MOD'
  | 'RAPID_VELOCITY'
  | 'SHARED_DEVICE_ACROSS_ACCOUNTS';

export interface ScenarioDescriptor {
  code: SimulationScenarioCode;
  name: string;
  description: string;
  expectedSignals: string[];
  syntheticLabel: string;
}

export const SIMULATION_SCENARIOS: ScenarioDescriptor[] = [
  {
    code: 'ACCOUNT_TAKEOVER',
    name: 'Account Takeover Sequence',
    description:
      'Simulates untrusted foreign-IP access, recent profile change, impossible travel jump, and an immediate high-value transfer.',
    expectedSignals: [
      'DEVICE_UNTRUSTED_HIGH_VALUE',
      'IP_NEW_UNSEEN_ADDRESS',
      'LOCATION_IMPOSSIBLE_TRAVEL',
      'CONTEXT_RECENT_PROFILE_CHANGE',
    ],
    syntheticLabel: '[SIMULATION] Isolated ATO Test Persona',
  },
  {
    code: 'COORDINATED_MULTI_ACCOUNT',
    name: 'Coordinated Multi-Account Fraud',
    description:
      'Runs synchronized high-risk transfers across two simulated accounts linked by shared IP and shared beneficiary.',
    expectedSignals: ['TX_CROSS_ACCOUNT_CORRELATION', 'AMOUNT_HIGH_DEVIATION'],
    syntheticLabel: '[SIMULATION] Isolated Multi-Account Cluster',
  },
  {
    code: 'MONEY_MULE_CHAIN',
    name: 'Money Mule Transfer Chain',
    description:
      'Replays rapid multi-beneficiary outgoing transfers dispersing funds across 3 newly added beneficiaries within minutes.',
    expectedSignals: [
      'TX_RAPID_FUND_MOVEMENT',
      'TX_NEW_BENEFICIARY_RAPID_TRANSFER',
      'VELOCITY_ELEVATED_FREQUENCY',
    ],
    syntheticLabel: '[SIMULATION] Isolated Mule Intermediary',
  },
  {
    code: 'SUSPICIOUS_BENEFICIARY_MOD',
    name: 'Suspicious Beneficiary Modification',
    description:
      'Adds a brand-new unverified beneficiary after a profile change and immediately triggers a high-value payout.',
    expectedSignals: [
      'TX_NEW_BENEFICIARY_RAPID_TRANSFER',
      'CONTEXT_RECENT_PROFILE_CHANGE',
    ],
    syntheticLabel: '[SIMULATION] Isolated Beneficiary Mod Persona',
  },
  {
    code: 'RAPID_VELOCITY',
    name: 'Rapid Transaction Velocity & Splitting',
    description:
      'Injects a 5-transaction burst of sub-threshold transfers within 3 minutes to test velocity & structuring escalation.',
    expectedSignals: [
      'TX_SPLITTING_STRUCTURING',
      'VELOCITY_CRITICAL_BURST',
    ],
    syntheticLabel: '[SIMULATION] Isolated Velocity Stress Persona',
  },
  {
    code: 'SHARED_DEVICE_ACROSS_ACCOUNTS',
    name: 'Shared Device Across Accounts',
    description:
      'Links two isolated simulation accounts via a shared fingerprint relationship and replays transfers triggering cross-account correlation.',
    expectedSignals: [
      'TX_CROSS_ACCOUNT_CORRELATION',
      'DEVICE_UNTRUSTED_HIGH_VALUE',
    ],
    syntheticLabel: '[SIMULATION] Isolated Shared-Device Ring',
  },
];

async function createIsolatedSimulationCustomer(suffix: string, city = 'Bengaluru', country = 'India') {
  const uniqueTag = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const externalId = `SIM-${suffix}-${uniqueTag}`.slice(0, 48);

  return prisma.customer.create({
    data: {
      externalId,
      fullName: `[SIMULATION] ${suffix} Subject`,
      email: `${externalId.toLowerCase()}@sim.riskpulse.local`,
      phone: '+91-90000-00000',
      kycStatus: KycStatus.VERIFIED,
      isSimulation: true,
      profile: {
        create: {
          city,
          country,
          occupation: 'Simulation Test Subject',
          expectedMonthlyVolume: 40_000,
          averageTransactionAmount: 5_000,
          preferredCurrency: 'INR',
          lastProfileChangeAt: new Date(Date.now() - 20 * 60_000),
        },
      },
    },
    include: { profile: true },
  });
}

export async function listSimulationScenariosAndHistory() {
  const runs = await prisma.simulationRun.findMany({
    orderBy: { createdAt: 'desc' },
    take: 25,
    include: {
      actorUser: { select: { id: true, name: true, role: true } },
    },
  });

  return {
    scenarios: SIMULATION_SCENARIOS,
    runs,
  };
}

export async function executeSimulationScenario(
  scenarioCode: SimulationScenarioCode,
  actorUserId: string,
  ipAddress?: string
) {
  const descriptor = SIMULATION_SCENARIOS.find((s) => s.code === scenarioCode);
  if (!descriptor) {
    throw new Error(`Unknown simulation scenario: ${scenarioCode}`);
  }

  const now = Date.now();
  const stepResults: Array<{
    stepOrder: number;
    label: string;
    transactionId: string;
    amount: number;
    currency: string;
    channel: string;
    status: string;
    riskScore: number;
    riskLevel: string;
    alertGenerated: boolean;
    triggeredSignals: Array<{
      code: string;
      ruleTriggered?: string;
      points: number;
      description: string;
    }>;
    timestamp: string;
  }> = [];

  const primaryCust = await createIsolatedSimulationCustomer(scenarioCode);
  const relatedAccountIds: string[] = [primaryCust.externalId];
  const relatedDeviceLabels: string[] = [];

  // Baseline device + historical transaction so IP/location/baseline rules have real anchor
  const trustedDev = await prisma.device.create({
    data: {
      customerId: primaryCust.id,
      fingerprintHash: `sim-trusted-${primaryCust.id}`,
      deviceName: '[SIMULATION] Primary Mobile',
      os: 'Android 15',
      browser: 'Chrome Mobile',
      isTrusted: true,
    },
  });
  relatedDeviceLabels.push(`${trustedDev.deviceName} (${trustedDev.fingerprintHash})`);

  const baseTx = await ingestTransaction({
    customerId: primaryCust.id,
    deviceId: trustedDev.id,
    amount: 4200,
    currency: 'INR',
    channel: 'UPI',
    ipAddress: '103.21.44.10',
    location: 'Bengaluru',
    country: 'India',
    latitude: 12.9716,
    longitude: 77.5946,
    timestamp: new Date(now - 2 * 3_600_000),
    isSimulation: true,
  });

  const recordStep = (
    stepOrder: number,
    label: string,
    out: Awaited<ReturnType<typeof ingestTransaction>>
  ) => {
    const rawSigs = Array.isArray(out.riskAssessment.triggeredSignals)
      ? (out.riskAssessment.triggeredSignals as Array<{
          code: string;
          ruleTriggered?: string;
          points: number;
          description: string;
        }>)
      : [];

    stepResults.push({
      stepOrder,
      label,
      transactionId: out.transaction.id,
      amount: out.transaction.amount,
      currency: out.transaction.currency,
      channel: out.transaction.channel,
      status: out.transaction.status,
      riskScore: Math.round(out.riskAssessment.riskScore),
      riskLevel: out.riskAssessment.riskLevel,
      alertGenerated: Boolean(out.alert),
      triggeredSignals: rawSigs,
      timestamp: out.transaction.timestamp.toISOString(),
    });
  };

  recordStep(1, 'Normal baseline transaction from trusted device', baseTx);

  if (scenarioCode === 'ACCOUNT_TAKEOVER') {
    const untrustedDev = await prisma.device.create({
      data: {
        customerId: primaryCust.id,
        fingerprintHash: `sim-ato-dev-${primaryCust.id}`,
        deviceName: '[SIMULATION] Unrecognized Linux Browser',
        os: 'Linux',
        browser: 'Headless Chrome',
        isTrusted: false,
      },
    });
    relatedDeviceLabels.push(`${untrustedDev.deviceName} (${untrustedDev.fingerprintHash})`);

    await prisma.behaviourEvent.createMany({
      data: [
        {
          customerId: primaryCust.id,
          deviceId: untrustedDev.id,
          eventType: 'FORM_SUBMIT',
          actionCategory: 'TRANSFER_FORM',
          durationMs: 95,
          timestamp: new Date(now - 9 * 60_000),
        },
        {
          customerId: primaryCust.id,
          deviceId: untrustedDev.id,
          eventType: 'PROFILE_MODIFIED',
          actionCategory: 'PROFILE_EDIT',
          durationMs: 110,
          timestamp: new Date(now - 8 * 60_000),
        },
      ],
    });

    const atoTx = await ingestTransaction({
      customerId: primaryCust.id,
      deviceId: untrustedDev.id,
      amount: 88_000,
      currency: 'INR',
      channel: 'IMPS',
      ipAddress: '185.220.101.44',
      location: 'Frankfurt',
      country: 'Germany',
      latitude: 50.1109,
      longitude: 8.6821,
      timestamp: new Date(now - 1 * 60_000),
      isSimulation: true,
    });
    recordStep(2, 'Untrusted device + impossible travel + profile change + sweep', atoTx);
  } else if (scenarioCode === 'COORDINATED_MULTI_ACCOUNT' || scenarioCode === 'SHARED_DEVICE_ACROSS_ACCOUNTS') {
    const accomplice = await createIsolatedSimulationCustomer(`${scenarioCode}-PEER`);
    relatedAccountIds.push(accomplice.externalId);

    const sharedFp = `sim-shared-fp-${Date.now()}`;
    const sharedDev = await prisma.device.create({
      data: {
        customerId: accomplice.id,
        fingerprintHash: sharedFp,
        deviceName: '[SIMULATION] Shared Collusive Device',
        os: 'Windows 11',
        browser: 'Firefox',
        isTrusted: false,
      },
    });
    relatedDeviceLabels.push(`${sharedDev.deviceName} (${sharedFp})`);

    await prisma.customer.update({
      where: { id: accomplice.id },
      data: { riskLevel: 'CRITICAL', riskScore: 88, isFlagged: true },
    });

    const sharedBenNumber = `SIM-MULE-${Date.now().toString().slice(-6)}`;
    const benPrimary = await prisma.beneficiary.create({
      data: {
        customerId: primaryCust.id,
        name: '[SIMULATION] Funnel Payee',
        accountNumber: sharedBenNumber,
        bankCode: 'SIMB001',
        isVerified: false,
      },
    });
    const benAccomplice = await prisma.beneficiary.create({
      data: {
        customerId: accomplice.id,
        name: '[SIMULATION] Funnel Payee',
        accountNumber: sharedBenNumber,
        bankCode: 'SIMB001',
        isVerified: false,
      },
    });

    await prisma.accountRelationship.create({
      data: {
        sourceCustomerId: primaryCust.id,
        targetCustomerId: accomplice.id,
        relationshipType: 'SHARED_DEVICE',
        sharedAttribute: sharedFp,
        confidenceScore: 0.92,
      },
    });

    const accompliceTx = await ingestTransaction({
      customerId: accomplice.id,
      deviceId: sharedDev.id,
      beneficiaryId: benAccomplice.id,
      amount: 45_000,
      currency: 'INR',
      channel: 'NEFT',
      ipAddress: '198.51.100.77',
      location: 'Mumbai',
      country: 'India',
      timestamp: new Date(now - 5 * 60_000),
      isSimulation: true,
    });
    recordStep(2, 'Accomplice high-risk transfer on shared infrastructure', accompliceTx);

    const primaryCorrelatedTx = await ingestTransaction({
      customerId: primaryCust.id,
      deviceId: sharedDev.id,
      beneficiaryId: benPrimary.id,
      amount: 55_000,
      currency: 'INR',
      channel: 'NEFT',
      ipAddress: '198.51.100.77',
      location: 'Mumbai',
      country: 'India',
      timestamp: new Date(now - 2 * 60_000),
      isSimulation: true,
    });
    recordStep(3, 'Primary account correlated transfer sharing device/IP/payee', primaryCorrelatedTx);
  } else if (scenarioCode === 'MONEY_MULE_CHAIN') {
    for (let i = 1; i <= 3; i++) {
      const ben = await prisma.beneficiary.create({
        data: {
          customerId: primaryCust.id,
          name: `[SIMULATION] Downstream Payee #${i}`,
          accountNumber: `SIM-HOP-${i}-${Date.now().toString().slice(-4)}`,
          bankCode: 'SIMMULE',
          isVerified: false,
          addedAt: new Date(now - (12 - i) * 60_000),
        },
      });
      const out = await ingestTransaction({
        customerId: primaryCust.id,
        deviceId: trustedDev.id,
        beneficiaryId: ben.id,
        amount: 26_000 + i * 2000,
        currency: 'INR',
        channel: 'IMPS',
        ipAddress: '103.21.44.10',
        location: 'Bengaluru',
        country: 'India',
        timestamp: new Date(now - (4 - i) * 2 * 60_000),
        isSimulation: true,
      });
      recordStep(i + 1, `Rapid outward dispersion hop #${i} to new payee`, out);
    }
  } else if (scenarioCode === 'SUSPICIOUS_BENEFICIARY_MOD') {
    const newBen = await prisma.beneficiary.create({
      data: {
        customerId: primaryCust.id,
        name: '[SIMULATION] Newly Added Payee',
        accountNumber: `SIM-NEWBEN-${Date.now().toString().slice(-5)}`,
        bankCode: 'SIMNEW',
        isVerified: false,
        addedAt: new Date(now - 10 * 60_000),
      },
    });
    const out = await ingestTransaction({
      customerId: primaryCust.id,
      deviceId: trustedDev.id,
      beneficiaryId: newBen.id,
      amount: 64_000,
      currency: 'INR',
      channel: 'IMPS',
      ipAddress: '103.21.44.10',
      location: 'Bengaluru',
      country: 'India',
      timestamp: new Date(now - 1 * 60_000),
      isSimulation: true,
    });
    recordStep(2, 'Immediate high-value payout 10m after new payee addition', out);
  } else if (scenarioCode === 'RAPID_VELOCITY') {
    for (let i = 1; i <= 5; i++) {
      const out = await ingestTransaction({
        customerId: primaryCust.id,
        deviceId: trustedDev.id,
        amount: 16_500 + i * 500,
        currency: 'INR',
        channel: 'UPI',
        ipAddress: '103.21.44.10',
        location: 'Bengaluru',
        country: 'India',
        timestamp: new Date(now - (6 - i) * 30_000),
        isSimulation: true,
      });
      recordStep(i + 1, `Structured burst transfer #${i}`, out);
    }
  }

  const peakRiskScore = Math.max(...stepResults.map((s) => s.riskScore), 0);
  const alertsGenerated = stepResults.filter((s) => s.alertGenerated).length;
  const triggeredRuleCodes = Array.from(
    new Set(stepResults.flatMap((s) => s.triggeredSignals.map((sig) => sig.code)))
  );

  const outcomeSummary = {
    scenarioCode,
    scenarioName: descriptor.name,
    eventsInjected: stepResults.length,
    peakRiskScore,
    alertsGenerated,
    triggeredRuleCodes,
    relatedAccountIds,
    relatedDeviceLabels,
    isolationNote:
      'All simulation events were tagged isSimulation=true and processed through RiskPulse RULE_ENGINE_V2 without altering production customer aggregates.',
  };

  const savedRun = await prisma.simulationRun.create({
    data: {
      scenarioCode,
      scenarioName: descriptor.name,
      actorUserId,
      simulationCustomerId: primaryCust.id,
      eventsInjected: stepResults.length,
      peakRiskScore,
      alertsGenerated,
      triggeredRules: triggeredRuleCodes as unknown as Prisma.InputJsonValue,
      outcomeSummary: outcomeSummary as unknown as Prisma.InputJsonValue,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: actorUserId,
      action: 'ATTACK_SIMULATION_EXECUTED',
      entityType: 'SimulationRun',
      entityId: savedRun.id,
      details: {
        scenarioCode,
        peakRiskScore,
        alertsGenerated,
        eventsInjected: stepResults.length,
      },
      ipAddress: ipAddress ?? null,
    },
  });

  return {
    run: savedRun,
    steps: stepResults,
    relatedAccountIds,
    relatedDeviceLabels,
    summary: outcomeSummary,
  };
}
