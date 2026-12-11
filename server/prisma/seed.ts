import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import {
  AlertStatus,
  CaseStatus,
  KycStatus,
  PrismaClient,
  RiskLevel,
  Role,
  TransactionStatus,
} from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

const DEMO_EXTERNAL_IDS = [
  'DEMO-CUST-001',
  'DEMO-CUST-002',
  'DEMO-CUST-003',
  'DEMO-CUST-004',
  'DEMO-CUST-005',
  'DEMO-CUST-006',
] as const;

async function main(): Promise<void> {
  console.log('🌱 Starting idempotent RiskPulse [SYNTHETIC DEMO] seed...');

  // 1. Upsert 3 demo staff users (preserving anwar@riskpulse.io or any existing users)
  const passwordHash = await bcrypt.hash('Password123!', 12);

  const [adminUser, investigatorUser, analystUser] = await Promise.all([
    prisma.user.upsert({
      where: { email: 'admin@riskpulse.io' },
      update: {
        name: 'Demo Admin [SYNTHETIC DEMO]',
        passwordHash,
        role: Role.ADMIN,
        isActive: true,
      },
      create: {
        email: 'admin@riskpulse.io',
        passwordHash,
        name: 'Demo Admin [SYNTHETIC DEMO]',
        role: Role.ADMIN,
        isActive: true,
      },
    }),
    prisma.user.upsert({
      where: { email: 'investigator@riskpulse.io' },
      update: {
        name: 'Demo Investigator [SYNTHETIC DEMO]',
        passwordHash,
        role: Role.INVESTIGATOR,
        isActive: true,
      },
      create: {
        email: 'investigator@riskpulse.io',
        passwordHash,
        name: 'Demo Investigator [SYNTHETIC DEMO]',
        role: Role.INVESTIGATOR,
        isActive: true,
      },
    }),
    prisma.user.upsert({
      where: { email: 'analyst@riskpulse.io' },
      update: {
        name: 'Demo Analyst [SYNTHETIC DEMO]',
        passwordHash,
        role: Role.ANALYST,
        isActive: true,
      },
      create: {
        email: 'analyst@riskpulse.io',
        passwordHash,
        name: 'Demo Analyst [SYNTHETIC DEMO]',
        role: Role.ANALYST,
        isActive: true,
      },
    }),
  ]);

  console.log(
    `✔ Staff users ready: ${adminUser.email}, ${investigatorUser.email}, ${analystUser.email}`
  );

  // 2. Clean previous synthetic demo records only (cascade cleans linked demo child rows)
  await prisma.investigationCase.deleteMany({
    where: { caseNumber: 'CASE-2026-9001' },
  });
  await prisma.device.deleteMany({
    where: { fingerprintHash: { startsWith: 'fp-demo-' } },
  });
  await prisma.customer.deleteMany({
    where: { externalId: { in: [...DEMO_EXTERNAL_IDS] } },
  });

  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000);
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000);

  // ==========================================================================
  // GROUP A: 2 Normal Low-Risk Retail Customers (DEMO-CUST-001 & DEMO-CUST-002)
  // ==========================================================================
  const priya = await prisma.customer.create({
    data: {
      externalId: 'DEMO-CUST-001',
      fullName: 'Priya Nair',
      email: 'priya.nair.demo@riskpulse.example',
      phone: '+919845011001',
      kycStatus: KycStatus.VERIFIED,
      riskScore: 5,
      riskLevel: RiskLevel.LOW,
      isFlagged: false,
      profile: {
        create: {
          address: '[SYNTHETIC DEMO] 44 Indiranagar 100ft Rd',
          city: 'Bengaluru',
          country: 'India',
          occupation: 'Product Designer',
          expectedMonthlyVolume: 60000,
          averageTransactionAmount: 3500,
          preferredCurrency: 'INR',
        },
      },
    },
  });

  const vikram = await prisma.customer.create({
    data: {
      externalId: 'DEMO-CUST-002',
      fullName: 'Vikram Menon',
      email: 'vikram.menon.demo@riskpulse.example',
      phone: '+919845011002',
      kycStatus: KycStatus.VERIFIED,
      riskScore: 8,
      riskLevel: RiskLevel.LOW,
      isFlagged: false,
      profile: {
        create: {
          address: '[SYNTHETIC DEMO] 19 Panampilly Nagar',
          city: 'Kochi',
          country: 'India',
          occupation: 'Civil Engineer',
          expectedMonthlyVolume: 85000,
          averageTransactionAmount: 6000,
          preferredCurrency: 'INR',
        },
      },
    },
  });

  // Generate ephemeral ECDSA P-256 keypair for DEMO-CUST-001 device signature verification demo
  // NEVER persist the private key in PostgreSQL.
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const sampleChallenge = 'riskpulse-demo-challenge-2026';
  const sampleSignatureBase64 = crypto
    .sign('sha256', Buffer.from(sampleChallenge, 'utf8'), privateKey)
    .toString('base64');

  const priyaDevice = await prisma.device.create({
    data: {
      customerId: priya.id,
      fingerprintHash: 'fp-demo-priya-iphone15-01',
      deviceName: 'iPhone 15 Pro [SYNTHETIC DEMO]',
      os: 'iOS 18',
      browser: 'Safari',
      isTrusted: true,
      firstSeenAt: hoursAgo(240),
      lastSeenAt: minsAgo(30),
      signatures: {
        create: {
          publicKey,
          algorithm: 'ECDSA-P256',
          isActive: true,
        },
      },
    },
  });

  const vikramDevice = await prisma.device.create({
    data: {
      customerId: vikram.id,
      fingerprintHash: 'fp-demo-vikram-s24-02',
      deviceName: 'Galaxy S24 [SYNTHETIC DEMO]',
      os: 'Android 15',
      browser: 'Chrome',
      isTrusted: true,
      firstSeenAt: hoursAgo(300),
      lastSeenAt: hoursAgo(2),
    },
  });

  // Baseline behavioural events & normal transactions for Priya & Vikram
  await prisma.behaviourEvent.createMany({
    data: [
      {
        customerId: priya.id,
        deviceId: priyaDevice.id,
        eventType: 'DASHBOARD_VIEW',
        actionCategory: 'NAVIGATION',
        durationMs: 1450,
        metadata: { syntheticDemo: true, screen: 'overview' },
        timestamp: hoursAgo(25),
      },
      {
        customerId: priya.id,
        deviceId: priyaDevice.id,
        eventType: 'BENEFICIARY_SELECT',
        actionCategory: 'PAYMENT_FLOW',
        durationMs: 2100,
        metadata: { syntheticDemo: true },
        timestamp: hoursAgo(24),
      },
      {
        customerId: priya.id,
        deviceId: priyaDevice.id,
        eventType: 'PAYMENT_CONFIRM',
        actionCategory: 'PAYMENT_FLOW',
        durationMs: 1850,
        metadata: { syntheticDemo: true },
        timestamp: minsAgo(35),
      },
    ],
  });

  const priyaTx = await prisma.transaction.create({
    data: {
      customerId: priya.id,
      deviceId: priyaDevice.id,
      amount: 3200,
      currency: 'INR',
      channel: 'UPI',
      status: TransactionStatus.COMPLETED,
      ipAddress: '49.207.192.11',
      location: 'Bengaluru',
      country: 'India',
      latitude: 12.9716,
      longitude: 77.5946,
      riskScore: 5,
      riskLevel: RiskLevel.LOW,
      timestamp: minsAgo(34),
    },
  });

  await prisma.riskAssessment.create({
    data: {
      customerId: priya.id,
      transactionId: priyaTx.id,
      riskScore: 5,
      riskLevel: RiskLevel.LOW,
      triggeredSignals: [],
      explanations: [
        '[SYNTHETIC DEMO] Risk score 5/100 (LOW) indicates normal retail transaction matching historical baseline.',
      ],
      modelUsed: 'RULE_ENGINE_V1',
      supportingEventIds: [],
      createdAt: minsAgo(34),
    },
  });

  const vikramTx = await prisma.transaction.create({
    data: {
      customerId: vikram.id,
      deviceId: vikramDevice.id,
      amount: 5400,
      currency: 'INR',
      channel: 'NEFT',
      status: TransactionStatus.COMPLETED,
      ipAddress: '117.211.84.20',
      location: 'Kochi',
      country: 'India',
      latitude: 9.9312,
      longitude: 76.2673,
      riskScore: 8,
      riskLevel: RiskLevel.LOW,
      timestamp: hoursAgo(3),
    },
  });

  await prisma.riskAssessment.create({
    data: {
      customerId: vikram.id,
      transactionId: vikramTx.id,
      riskScore: 8,
      riskLevel: RiskLevel.LOW,
      triggeredSignals: [],
      explanations: [
        '[SYNTHETIC DEMO] Risk score 8/100 (LOW) indicates normal retail transfer.',
      ],
      modelUsed: 'RULE_ENGINE_V1',
      supportingEventIds: [],
      createdAt: hoursAgo(3),
    },
  });

  // ==========================================================================
  // GROUP B: 3 Mule-Ring Cluster Customers (DEMO-CUST-003, 004, 005)
  // Sharing device `fp-demo-mule-shared-device-99`, IP `103.45.88.210`,
  // and beneficiary `MULE-ACC-889900`
  // ==========================================================================
  const SHARED_MULE_IP = '103.45.88.210';
  const SHARED_MULE_ACCOUNT = 'MULE-ACC-889900';
  const SHARED_MULE_FINGERPRINT = 'fp-demo-mule-shared-device-99';

  const arjun = await prisma.customer.create({
    data: {
      externalId: 'DEMO-CUST-003',
      fullName: 'Arjun Verma',
      email: 'arjun.verma.demo@riskpulse.example',
      phone: '+919845011003',
      kycStatus: KycStatus.FLAGGED,
      riskScore: 68,
      riskLevel: RiskLevel.HIGH,
      isFlagged: true,
      profile: {
        create: {
          address: '[SYNTHETIC DEMO] Sector 18',
          city: 'Noida',
          country: 'India',
          occupation: 'Freelance Consultant',
          expectedMonthlyVolume: 40000,
          averageTransactionAmount: 4000,
          preferredCurrency: 'INR',
          lastProfileChangeAt: hoursAgo(4),
        },
      },
    },
  });

  const sneha = await prisma.customer.create({
    data: {
      externalId: 'DEMO-CUST-004',
      fullName: 'Sneha Kulkarni',
      email: 'sneha.kulkarni.demo@riskpulse.example',
      phone: '+919845011004',
      kycStatus: KycStatus.FLAGGED,
      riskScore: 72,
      riskLevel: RiskLevel.HIGH,
      isFlagged: true,
      profile: {
        create: {
          address: '[SYNTHETIC DEMO] Kothrud Main Rd',
          city: 'Pune',
          country: 'India',
          occupation: 'Retail Trader',
          expectedMonthlyVolume: 45000,
          averageTransactionAmount: 4500,
          preferredCurrency: 'INR',
          lastProfileChangeAt: hoursAgo(3),
        },
      },
    },
  });

  const kabir = await prisma.customer.create({
    data: {
      externalId: 'DEMO-CUST-005',
      fullName: 'Kabir Das',
      email: 'kabir.das.demo@riskpulse.example',
      phone: '+919845011005',
      kycStatus: KycStatus.PENDING,
      riskScore: 65,
      riskLevel: RiskLevel.HIGH,
      isFlagged: true,
      profile: {
        create: {
          address: '[SYNTHETIC DEMO] Salt Lake Sector V',
          city: 'Kolkata',
          country: 'India',
          occupation: 'Student',
          expectedMonthlyVolume: 20000,
          averageTransactionAmount: 2000,
          preferredCurrency: 'INR',
        },
      },
    },
  });

  const sharedMuleDevice = await prisma.device.create({
    data: {
      customerId: arjun.id,
      fingerprintHash: SHARED_MULE_FINGERPRINT,
      deviceName: 'Shared Emulator Android x86 [SYNTHETIC DEMO]',
      os: 'Android 13',
      browser: 'Chrome WebView',
      isTrusted: false,
      firstSeenAt: hoursAgo(12),
      lastSeenAt: minsAgo(20),
    },
  });

  // Shared beneficiary account across all 3 mule-ring accounts
  const [arjunBen, snehaBen, kabirBen] = await Promise.all([
    prisma.beneficiary.create({
      data: {
        customerId: arjun.id,
        name: 'Apex Holdings [SYNTHETIC DEMO]',
        accountNumber: SHARED_MULE_ACCOUNT,
        bankCode: 'HDFC0009999',
        relationship: 'Vendor',
        isVerified: false,
      },
    }),
    prisma.beneficiary.create({
      data: {
        customerId: sneha.id,
        name: 'Apex Holdings [SYNTHETIC DEMO]',
        accountNumber: SHARED_MULE_ACCOUNT,
        bankCode: 'HDFC0009999',
        relationship: 'Business',
        isVerified: false,
      },
    }),
    prisma.beneficiary.create({
      data: {
        customerId: kabir.id,
        name: 'Apex Holdings [SYNTHETIC DEMO]',
        accountNumber: SHARED_MULE_ACCOUNT,
        bankCode: 'HDFC0009999',
        relationship: 'Friend',
        isVerified: false,
      },
    }),
  ]);

  // Transactions linking all 3 accounts to the shared device, IP, and beneficiary
  for (const [cust, ben, amt, score] of [
    [arjun, arjunBen, 28000, 68],
    [sneha, snehaBen, 31500, 72],
    [kabir, kabirBen, 19500, 65],
  ] as const) {
    const tx = await prisma.transaction.create({
      data: {
        customerId: cust.id,
        beneficiaryId: ben.id,
        deviceId: sharedMuleDevice.id,
        amount: amt,
        currency: 'INR',
        channel: 'IMPS',
        status: TransactionStatus.FLAGGED,
        ipAddress: SHARED_MULE_IP,
        location: 'Noida',
        country: 'India',
        riskScore: score,
        riskLevel: RiskLevel.HIGH,
        timestamp: minsAgo(45),
      },
    });

    const assessment = await prisma.riskAssessment.create({
      data: {
        customerId: cust.id,
        transactionId: tx.id,
        riskScore: score,
        riskLevel: RiskLevel.HIGH,
        triggeredSignals: [
          {
            code: 'AMOUNT_EXTREME_DEVIATION',
            category: 'AMOUNT',
            points: 20,
            maxPoints: 20,
            description: '[SYNTHETIC DEMO] Transfer significantly exceeds customer baseline.',
          },
          {
            code: 'DEVICE_UNTRUSTED_HIGH_VALUE',
            category: 'DEVICE',
            points: 15,
            maxPoints: 15,
            description: '[SYNTHETIC DEMO] High-value transfer from untrusted shared device.',
          },
        ],
        explanations: [
          `[SYNTHETIC DEMO] Risk score ${score}/100 (HIGH) is a risk indicator associated with shared device/IP/beneficiary activity, requiring investigator review.`,
        ],
        modelUsed: 'RULE_ENGINE_V1',
        supportingEventIds: [],
      },
    });

    await prisma.fraudAlert.create({
      data: {
        customerId: cust.id,
        riskAssessmentId: assessment.id,
        transactionId: tx.id,
        title: `[SYNTHETIC DEMO] HIGH Risk Mule-Cluster Indicator (${score}/100)`,
        description: `[SYNTHETIC DEMO] Coordinated transfer to shared beneficiary ${SHARED_MULE_ACCOUNT} from shared IP ${SHARED_MULE_IP}.`,
        riskScore: score,
        riskLevel: RiskLevel.HIGH,
        status: AlertStatus.ACKNOWLEDGED,
        acknowledgedById: investigatorUser.id,
      },
    });
  }

  // Explicit AccountRelationship edges connecting the cluster
  await prisma.accountRelationship.createMany({
    data: [
      {
        sourceCustomerId: arjun.id,
        targetCustomerId: sneha.id,
        relationshipType: 'SHARED_DEVICE',
        sharedAttribute: SHARED_MULE_FINGERPRINT,
        confidenceScore: 0.9,
      },
      {
        sourceCustomerId: sneha.id,
        targetCustomerId: kabir.id,
        relationshipType: 'SHARED_BENEFICIARY',
        sharedAttribute: SHARED_MULE_ACCOUNT,
        confidenceScore: 0.85,
      },
      {
        sourceCustomerId: arjun.id,
        targetCustomerId: kabir.id,
        relationshipType: 'SHARED_IP',
        sharedAttribute: SHARED_MULE_IP,
        confidenceScore: 0.7,
      },
    ],
  });

  // ==========================================================================
  // GROUP C: 1 Compromised High-Risk Account (DEMO-CUST-006 - Meera Krishnan)
  // Impossible travel (Bengaluru -> Frankfurt in 15 mins), high-value IMPS,
  // rapid behavioural automation anomaly, CRITICAL RiskAssessment, OPEN Alert,
  // and active InvestigationCase CASE-2026-9001
  // ==========================================================================
  const meera = await prisma.customer.create({
    data: {
      externalId: 'DEMO-CUST-006',
      fullName: 'Meera Krishnan',
      email: 'meera.krishnan.demo@riskpulse.example',
      phone: '+919845011006',
      kycStatus: KycStatus.VERIFIED,
      riskScore: 95,
      riskLevel: RiskLevel.CRITICAL,
      isFlagged: true,
      profile: {
        create: {
          address: '[SYNTHETIC DEMO] 88 Koramangala 4th Block',
          city: 'Bengaluru',
          country: 'India',
          occupation: 'Architect',
          expectedMonthlyVolume: 90000,
          averageTransactionAmount: 5000,
          preferredCurrency: 'INR',
          lastProfileChangeAt: minsAgo(20),
        },
      },
    },
  });

  const meeraTrustedDevice = await prisma.device.create({
    data: {
      customerId: meera.id,
      fingerprintHash: 'fp-demo-meera-macbook-06',
      deviceName: 'MacBook Air M3 [SYNTHETIC DEMO]',
      os: 'macOS 15',
      browser: 'Chrome',
      isTrusted: true,
      firstSeenAt: hoursAgo(500),
      lastSeenAt: minsAgo(25),
    },
  });

  // Historical baseline + rapid automated session events
  const meeraAnomalySession = await prisma.customerSession.create({
    data: {
      customerId: meera.id,
      tokenHash: 'demo-session-hash-meera-frankfurt',
      ipAddress: '185.199.110.42',
      userAgent: 'HeadlessChrome/131.0 [SYNTHETIC DEMO]',
      location: 'Frankfurt, Germany',
      startedAt: minsAgo(12),
      expiresAt: hoursAgo(-2),
      isActive: true,
    },
  });

  await prisma.behaviourEvent.createMany({
    data: [
      {
        customerId: meera.id,
        deviceId: meeraTrustedDevice.id,
        eventType: 'ACCOUNT_SUMMARY',
        actionCategory: 'NAVIGATION',
        durationMs: 1900,
        metadata: { syntheticDemo: true },
        timestamp: hoursAgo(48),
      },
      {
        customerId: meera.id,
        deviceId: meeraTrustedDevice.id,
        eventType: 'PAYEE_LIST',
        actionCategory: 'NAVIGATION',
        durationMs: 2200,
        metadata: { syntheticDemo: true },
        timestamp: hoursAgo(24),
      },
      {
        customerId: meera.id,
        deviceId: meeraTrustedDevice.id,
        eventType: 'BILL_PAY',
        actionCategory: 'PAYMENT_FLOW',
        durationMs: 2050,
        metadata: { syntheticDemo: true },
        timestamp: hoursAgo(12),
      },
      // Rapid scripted sequence in latest session (<150ms durations)
      {
        customerId: meera.id,
        sessionId: meeraAnomalySession.id,
        eventType: 'BENEFICIARY_ADD',
        actionCategory: 'PROFILE_UPDATE',
        durationMs: 85,
        metadata: { syntheticDemo: true, automatedCadence: true },
        timestamp: minsAgo(11),
      },
      {
        customerId: meera.id,
        sessionId: meeraAnomalySession.id,
        eventType: 'HIGH_VALUE_TRANSFER_INIT',
        actionCategory: 'PAYMENT_FLOW',
        durationMs: 92,
        metadata: { syntheticDemo: true, automatedCadence: true },
        timestamp: minsAgo(11),
      },
      {
        customerId: meera.id,
        sessionId: meeraAnomalySession.id,
        eventType: 'TRANSFER_SUBMIT',
        actionCategory: 'PAYMENT_FLOW',
        durationMs: 78,
        metadata: { syntheticDemo: true, automatedCadence: true },
        timestamp: minsAgo(10),
      },
    ],
  });

  // Prior normal transaction in Bengaluru 25 mins ago
  await prisma.transaction.create({
    data: {
      customerId: meera.id,
      deviceId: meeraTrustedDevice.id,
      amount: 4200,
      currency: 'INR',
      channel: 'UPI',
      status: TransactionStatus.COMPLETED,
      ipAddress: '49.37.198.55',
      location: 'Bengaluru',
      country: 'India',
      latitude: 12.9352,
      longitude: 77.6245,
      riskScore: 4,
      riskLevel: RiskLevel.LOW,
      timestamp: minsAgo(25),
    },
  });

  // Impossible travel high-value transaction from Frankfurt 10 mins ago (15 min gap)
  const meeraCriticalTx = await prisma.transaction.create({
    data: {
      customerId: meera.id,
      amount: 95000,
      currency: 'INR',
      channel: 'IMPS',
      status: TransactionStatus.BLOCKED,
      ipAddress: '185.199.110.42',
      location: 'Frankfurt',
      country: 'Germany',
      latitude: 50.1109,
      longitude: 8.6821,
      riskScore: 95,
      riskLevel: RiskLevel.CRITICAL,
      timestamp: minsAgo(10),
    },
  });

  const meeraAssessment = await prisma.riskAssessment.create({
    data: {
      customerId: meera.id,
      transactionId: meeraCriticalTx.id,
      riskScore: 95,
      riskLevel: RiskLevel.CRITICAL,
      triggeredSignals: [
        {
          code: 'AMOUNT_EXTREME_DEVIATION',
          category: 'AMOUNT',
          points: 20,
          maxPoints: 20,
          description: '[SYNTHETIC DEMO] INR 95000 is 19.0x average transaction amount (5000).',
        },
        {
          code: 'DEVICE_UNREGISTERED',
          category: 'DEVICE',
          points: 15,
          maxPoints: 15,
          description: '[SYNTHETIC DEMO] High-value transaction submitted without a registered customer device.',
        },
        {
          code: 'IP_NEW_UNSEEN_ADDRESS',
          category: 'IP_NETWORK',
          points: 15,
          maxPoints: 15,
          description: '[SYNTHETIC DEMO] Transaction originated from unseen IP 185.199.110.42.',
        },
        {
          code: 'LOCATION_IMPOSSIBLE_TRAVEL',
          category: 'LOCATION',
          points: 10,
          maxPoints: 10,
          description: '[SYNTHETIC DEMO] Impossible travel: Bengaluru -> Frankfurt (~7,400 km) within 15 minutes.',
        },
        {
          code: 'CONTEXT_BEHAVIOURAL_DEVIATION',
          category: 'BEHAVIOUR',
          points: 10,
          maxPoints: 10,
          description: '[SYNTHETIC DEMO] Rapid sub-100ms interaction cadence detected.',
        },
        {
          code: 'CONTEXT_RECENT_PROFILE_CHANGE',
          category: 'PROFILE_CHANGE',
          points: 10,
          maxPoints: 10,
          description: '[SYNTHETIC DEMO] Profile/beneficiary changed 10 minutes before transfer.',
        },
      ],
      explanations: [
        '[SYNTHETIC DEMO] Risk score 95/100 (CRITICAL) is a probabilistic risk indicator based on 6 triggered signals, not standalone proof of fraud.',
        '[+20 pts | AMOUNT] INR 95,000 is 19.0x historical average (INR 5,000).',
        '[+15 pts | DEVICE] Unregistered device used for high-value IMPS transfer.',
        '[+15 pts | IP_NETWORK] Unseen foreign IP address (185.199.110.42).',
        '[+10 pts | LOCATION] Impossible travel between Bengaluru and Frankfurt in 15 minutes.',
        '[+10 pts | BEHAVIOUR] Rapid automated interaction cadence (<100ms durations).',
        '[+10 pts | PROFILE_CHANGE] Profile updated immediately prior to transfer.',
      ],
      modelUsed: 'RULE_ENGINE_V1',
      supportingEventIds: [],
      createdAt: minsAgo(10),
    },
  });

  await prisma.fraudAlert.create({
    data: {
      customerId: meera.id,
      riskAssessmentId: meeraAssessment.id,
      transactionId: meeraCriticalTx.id,
      title: '[SYNTHETIC DEMO] CRITICAL Account Takeover Indicator (95/100)',
      description:
        '[SYNTHETIC DEMO] Blocked INR 95,000 IMPS transfer exhibiting impossible travel (Bengaluru -> Frankfurt in 15 min) and automated session cadence.',
      riskScore: 95,
      riskLevel: RiskLevel.CRITICAL,
      status: AlertStatus.OPEN,
    },
  });

  await prisma.investigationCase.create({
    data: {
      caseNumber: 'CASE-2026-9001',
      customerId: meera.id,
      assignedToId: investigatorUser.id,
      title: '[SYNTHETIC DEMO] Suspected ATO & Impossible Travel - Meera Krishnan',
      summary:
        '[SYNTHETIC DEMO] High-value IMPS transfer blocked after rapid profile modification, sub-100ms interaction cadence, and Bengaluru -> Frankfurt geo-velocity anomaly.',
      status: CaseStatus.IN_PROGRESS,
      priority: RiskLevel.CRITICAL,
      notes: {
        create: {
          authorId: investigatorUser.id,
          content:
            '[SYNTHETIC DEMO] Initial triage complete. Outbound IMPS transfer held in BLOCKED status pending customer voice verification.',
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: adminUser.id,
      action: 'SYNTHETIC_DEMO_SEEDED',
      entityType: 'System',
      entityId: 'DEMO-SEED-V1',
      details: {
        syntheticDemo: true,
        customersSeeded: DEMO_EXTERNAL_IDS.length,
        caseNumber: 'CASE-2026-9001',
      },
      ipAddress: '127.0.0.1',
    },
  });

  console.log('✅ RiskPulse [SYNTHETIC DEMO] seed completed successfully!');
  console.log('------------------------------------------------------------');
  console.log('Demo Staff Logins (Password: Password123!):');
  console.log('  - ADMIN:        admin@riskpulse.io');
  console.log('  - INVESTIGATOR: investigator@riskpulse.io');
  console.log('  - ANALYST:      analyst@riskpulse.io');
  console.log('Sample ECDSA P-256 Device Verification Payload (POST /api/devices/verify):');
  console.log(
    JSON.stringify(
      {
        deviceId: priyaDevice.id,
        challenge: sampleChallenge,
        signatureBase64: sampleSignatureBase64,
      },
      null,
      2
    )
  );
  console.log('------------------------------------------------------------');
}

main()
  .catch((error) => {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
