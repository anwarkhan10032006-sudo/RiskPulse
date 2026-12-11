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

async function main(): Promise<void> {
  console.log('🧹 Purging all existing records from Neon PostgreSQL...');

  // Delete in dependency-safe order so every table starts completely clean
  await prisma.auditLog.deleteMany();
  await prisma.simulationRun.deleteMany();
  await prisma.networkInvestigationHistory.deleteMany();
  await prisma.investigatorFeedback.deleteMany();
  await prisma.investigationNote.deleteMany();
  await prisma.caseStatusHistory.deleteMany();
  await prisma.investigationCase.deleteMany();
  await prisma.accountRelationship.deleteMany();
  await prisma.fraudAlert.deleteMany();
  await prisma.riskAssessment.deleteMany();
  await prisma.behaviourEvent.deleteMany();
  await prisma.customerSession.deleteMany();
  await prisma.deviceSignature.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.device.deleteMany();
  await prisma.beneficiary.deleteMany();
  await prisma.customerProfile.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.user.deleteMany();

  console.log('🌱 Seeding 3 role accounts + strictly 5 working customer/transaction records...');

  // 1. Seed 3 Role-Based Staff Accounts
  const [adminHash, investigatorHash, analystHash] = await Promise.all([
    bcrypt.hash('Admin@12345', 12),
    bcrypt.hash('Invest@12345', 12),
    bcrypt.hash('Analyst@12345', 12),
  ]);

  const [adminUser, investigatorUser, analystUser] = await Promise.all([
    prisma.user.create({
      data: {
        email: 'admin@riskpulse.io',
        passwordHash: adminHash,
        name: 'Aarav Kapoor',
        role: Role.ADMIN,
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        email: 'investigator@riskpulse.io',
        passwordHash: investigatorHash,
        name: 'Divya Menon',
        role: Role.INVESTIGATOR,
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        email: 'analyst@riskpulse.io',
        passwordHash: analystHash,
        name: 'Siddharth Rao',
        role: Role.ANALYST,
        isActive: true,
      },
    }),
  ]);

  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000);
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000);
  const daysAgo = (d: number) => new Date(now - d * 24 * 3_600_000);

  // Ephemeral ECDSA P-256 public keys (private keys are never persisted)
  const key1 = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const key2 = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  // 2. Seed Exactly 5 Customers (1 Low, 2 Medium, 1 High, 1 Critical)
  const c1 = await prisma.customer.create({
    data: {
      externalId: 'CUST-001',
      fullName: 'Ananya Iyer',
      email: 'ananya.iyer@fintech.in',
      phone: '+919845010001',
      kycStatus: KycStatus.VERIFIED,
      riskScore: 12,
      riskLevel: RiskLevel.LOW,
      isFlagged: false,
      profile: {
        create: {
          address: '42 Indiranagar 12th Main',
          city: 'Bengaluru',
          country: 'India',
          occupation: 'Product Manager',
          expectedMonthlyVolume: 80000,
          averageTransactionAmount: 4500,
          preferredCurrency: 'INR',
        },
      },
    },
  });

  const c2 = await prisma.customer.create({
    data: {
      externalId: 'CUST-002',
      fullName: 'Rohan Kulkarni',
      email: 'rohan.kulkarni@fintech.in',
      phone: '+919820010002',
      kycStatus: KycStatus.VERIFIED,
      riskScore: 42,
      riskLevel: RiskLevel.MEDIUM,
      isFlagged: false,
      profile: {
        create: {
          address: '18 Bandra West Pali Hill',
          city: 'Mumbai',
          country: 'India',
          occupation: 'Operations Lead',
          expectedMonthlyVolume: 120000,
          averageTransactionAmount: 8000,
          preferredCurrency: 'INR',
        },
      },
    },
  });

  const c3 = await prisma.customer.create({
    data: {
      externalId: 'CUST-003',
      fullName: 'Neha Sharma',
      email: 'neha.sharma@fintech.in',
      phone: '+919860010003',
      kycStatus: KycStatus.VERIFIED,
      riskScore: 48,
      riskLevel: RiskLevel.MEDIUM,
      isFlagged: false,
      profile: {
        create: {
          address: '77 Baner High Street',
          city: 'Pune',
          country: 'India',
          occupation: 'Independent Consultant',
          expectedMonthlyVolume: 95000,
          averageTransactionAmount: 9000,
          preferredCurrency: 'INR',
          lastProfileChangeAt: hoursAgo(8),
        },
      },
    },
  });

  const c4 = await prisma.customer.create({
    data: {
      externalId: 'CUST-004',
      fullName: 'Vikram Deshmukh',
      email: 'vikram.deshmukh@fintech.in',
      phone: '+919811010004',
      kycStatus: KycStatus.FLAGGED,
      riskScore: 74,
      riskLevel: RiskLevel.HIGH,
      isFlagged: true,
      profile: {
        create: {
          address: '14 Connaught Circus',
          city: 'New Delhi',
          country: 'India',
          occupation: 'Wholesale Trader',
          expectedMonthlyVolume: 110000,
          averageTransactionAmount: 10000,
          preferredCurrency: 'INR',
          lastProfileChangeAt: hoursAgo(3),
        },
      },
    },
  });

  const c5 = await prisma.customer.create({
    data: {
      externalId: 'CUST-005',
      fullName: 'Meera Nair',
      email: 'meera.nair@fintech.in',
      phone: '+919847010005',
      kycStatus: KycStatus.FLAGGED,
      riskScore: 94,
      riskLevel: RiskLevel.CRITICAL,
      isFlagged: true,
      profile: {
        create: {
          address: '29 Panampilly Nagar',
          city: 'Kochi',
          country: 'India',
          occupation: 'Principal Architect',
          expectedMonthlyVolume: 140000,
          averageTransactionAmount: 12000,
          preferredCurrency: 'INR',
          lastProfileChangeAt: minsAgo(35),
        },
      },
    },
  });

  // 3. Devices & Public Keys
  const d1 = await prisma.device.create({
    data: {
      customerId: c1.id,
      fingerprintHash: 'fp-ananya-iphone15-pro',
      deviceName: 'iPhone 15 Pro',
      os: 'iOS 18',
      browser: 'Safari',
      isTrusted: true,
      firstSeenAt: daysAgo(40),
      lastSeenAt: hoursAgo(2),
      signatures: {
        create: {
          publicKey: key1.publicKey,
          algorithm: 'ECDSA-P256',
          isActive: true,
        },
      },
    },
  });

  const d2 = await prisma.device.create({
    data: {
      customerId: c2.id,
      fingerprintHash: 'fp-rohan-pixel9-pro',
      deviceName: 'Pixel 9 Pro',
      os: 'Android 15',
      browser: 'Chrome',
      isTrusted: true,
      firstSeenAt: daysAgo(30),
      lastSeenAt: hoursAgo(4),
      signatures: {
        create: {
          publicKey: key2.publicKey,
          algorithm: 'ECDSA-P256',
          isActive: true,
        },
      },
    },
  });

  const sharedDevice = await prisma.device.create({
    data: {
      customerId: c4.id,
      fingerprintHash: 'fp-shared-android-7741',
      deviceName: 'Redmi Note 13',
      os: 'Android 14',
      browser: 'Chrome Mobile',
      isTrusted: false,
      firstSeenAt: daysAgo(2),
      lastSeenAt: minsAgo(25),
    },
  });

  // 4. Beneficiaries (shared beneficiary across CUST-003, CUST-004, CUST-005 for network & mule views)
  const SHARED_MULE_ACC = 'ACC-7741-9920';
  const SHARED_IP = '103.54.22.19';

  const [b1, b2, b3, b4, b5] = await Promise.all([
    prisma.beneficiary.create({
      data: {
        customerId: c1.id,
        name: 'Kaveri Utilities',
        accountNumber: 'ACC-1001-2201',
        bankCode: 'HDFC0000101',
        relationship: 'Utility',
        isVerified: true,
      },
    }),
    prisma.beneficiary.create({
      data: {
        customerId: c2.id,
        name: 'Sahyadri Logistics',
        accountNumber: 'ACC-2002-3302',
        bankCode: 'ICIC0000202',
        relationship: 'Vendor',
        isVerified: true,
      },
    }),
    prisma.beneficiary.create({
      data: {
        customerId: c3.id,
        name: 'Zenith Clearing Hub',
        accountNumber: SHARED_MULE_ACC,
        bankCode: 'AXIS0000774',
        relationship: 'Business',
        isVerified: false,
      },
    }),
    prisma.beneficiary.create({
      data: {
        customerId: c4.id,
        name: 'Zenith Clearing Hub',
        accountNumber: SHARED_MULE_ACC,
        bankCode: 'AXIS0000774',
        relationship: 'Supplier',
        isVerified: false,
      },
    }),
    prisma.beneficiary.create({
      data: {
        customerId: c5.id,
        name: 'Zenith Clearing Hub',
        accountNumber: SHARED_MULE_ACC,
        bankCode: 'AXIS0000774',
        relationship: 'External',
        isVerified: false,
      },
    }),
  ]);

  // 5. Behaviour Events (for Customer Safety & ATO analysis)
  const c5Session = await prisma.customerSession.create({
    data: {
      customerId: c5.id,
      tokenHash: 'sess-meera-frankfurt-01',
      ipAddress: '185.199.110.42',
      userAgent: 'Chrome/131.0',
      location: 'Frankfurt, Germany',
      startedAt: minsAgo(30),
      expiresAt: hoursAgo(-4),
      isActive: true,
    },
  });

  await prisma.behaviourEvent.createMany({
    data: [
      {
        customerId: c1.id,
        deviceId: d1.id,
        eventType: 'PAYMENT_CONFIRM',
        actionCategory: 'PAYMENT_FLOW',
        durationMs: 1800,
        timestamp: daysAgo(1),
      },
      {
        customerId: c5.id,
        sessionId: c5Session.id,
        eventType: 'BENEFICIARY_ADD',
        actionCategory: 'PROFILE_UPDATE',
        durationMs: 90,
        timestamp: minsAgo(28),
      },
      {
        customerId: c5.id,
        sessionId: c5Session.id,
        eventType: 'TRANSFER_SUBMIT',
        actionCategory: 'PAYMENT_FLOW',
        durationMs: 82,
        timestamp: minsAgo(26),
      },
    ],
  });

  // 6. Seed Strictly 5 Representative Transactions + 5 RiskAssessments
  const tx1 = await prisma.transaction.create({
    data: {
      customerId: c1.id,
      beneficiaryId: b1.id,
      deviceId: d1.id,
      amount: 4200,
      currency: 'INR',
      channel: 'UPI',
      status: TransactionStatus.COMPLETED,
      ipAddress: '49.207.180.14',
      location: 'Bengaluru',
      country: 'India',
      latitude: 12.9716,
      longitude: 77.5946,
      riskScore: 12,
      riskLevel: RiskLevel.LOW,
      timestamp: daysAgo(3),
    },
  });

  const tx2 = await prisma.transaction.create({
    data: {
      customerId: c2.id,
      beneficiaryId: b2.id,
      deviceId: d2.id,
      amount: 24500,
      currency: 'INR',
      channel: 'NEFT',
      status: TransactionStatus.COMPLETED,
      ipAddress: '117.211.90.44',
      location: 'Mumbai',
      country: 'India',
      latitude: 19.076,
      longitude: 72.8777,
      riskScore: 42,
      riskLevel: RiskLevel.MEDIUM,
      timestamp: daysAgo(2),
    },
  });

  const tx3 = await prisma.transaction.create({
    data: {
      customerId: c3.id,
      beneficiaryId: b3.id,
      deviceId: sharedDevice.id,
      amount: 32000,
      currency: 'INR',
      channel: 'IMPS',
      status: TransactionStatus.COMPLETED,
      ipAddress: SHARED_IP,
      location: 'Pune',
      country: 'India',
      latitude: 18.5204,
      longitude: 73.8567,
      riskScore: 48,
      riskLevel: RiskLevel.MEDIUM,
      timestamp: daysAgo(1),
    },
  });

  const tx4 = await prisma.transaction.create({
    data: {
      customerId: c4.id,
      beneficiaryId: b4.id,
      deviceId: sharedDevice.id,
      amount: 68500,
      currency: 'INR',
      channel: 'IMPS',
      status: TransactionStatus.FLAGGED,
      ipAddress: SHARED_IP,
      location: 'New Delhi',
      country: 'India',
      latitude: 28.6139,
      longitude: 77.209,
      riskScore: 74,
      riskLevel: RiskLevel.HIGH,
      timestamp: hoursAgo(3),
    },
  });

  const tx5 = await prisma.transaction.create({
    data: {
      customerId: c5.id,
      beneficiaryId: b5.id,
      amount: 125000,
      currency: 'INR',
      channel: 'IMPS',
      status: TransactionStatus.BLOCKED,
      ipAddress: '185.199.110.42',
      location: 'Frankfurt',
      country: 'Germany',
      latitude: 50.1109,
      longitude: 8.6821,
      riskScore: 94,
      riskLevel: RiskLevel.CRITICAL,
      timestamp: minsAgo(25),
    },
  });

  await prisma.riskAssessment.create({
    data: {
      customerId: c1.id,
      transactionId: tx1.id,
      riskScore: 12,
      riskLevel: RiskLevel.LOW,
      triggeredSignals: [],
      explanations: ['Routine transfer matching regular spending and trusted device.'],
      supportingEventIds: [],
      createdAt: daysAgo(3),
    },
  });

  await prisma.riskAssessment.create({
    data: {
      customerId: c2.id,
      transactionId: tx2.id,
      riskScore: 42,
      riskLevel: RiskLevel.MEDIUM,
      triggeredSignals: [
        {
          code: 'AMOUNT_HIGH_DEVIATION',
          category: 'AMOUNT',
          points: 14,
          maxPoints: 20,
          description: 'Transfer amount is 3.1x higher than regular average.',
        },
      ],
      explanations: [
        'Moderate risk indicator: transfer is higher than typical history.',
      ],
      supportingEventIds: [],
      createdAt: daysAgo(2),
    },
  });

  await prisma.riskAssessment.create({
    data: {
      customerId: c3.id,
      transactionId: tx3.id,
      riskScore: 48,
      riskLevel: RiskLevel.MEDIUM,
      triggeredSignals: [
        {
          code: 'AMOUNT_HIGH_DEVIATION',
          category: 'AMOUNT',
          points: 14,
          maxPoints: 20,
          description: 'Transfer amount is 3.5x higher than regular average.',
        },
        {
          code: 'DEVICE_UNTRUSTED',
          category: 'DEVICE',
          points: 8,
          maxPoints: 15,
          description: 'Transfer submitted from an unverified device.',
        },
      ],
      explanations: [
        'Moderate risk indicator: unverified device and elevated transfer amount.',
      ],
      supportingEventIds: [],
      createdAt: daysAgo(1),
    },
  });

  const ra4 = await prisma.riskAssessment.create({
    data: {
      customerId: c4.id,
      transactionId: tx4.id,
      riskScore: 74,
      riskLevel: RiskLevel.HIGH,
      triggeredSignals: [
        {
          code: 'AMOUNT_EXTREME_DEVIATION',
          category: 'AMOUNT',
          points: 20,
          maxPoints: 20,
          description: 'INR 68,500 is 6.8x higher than customer average (INR 10,000).',
        },
        {
          code: 'DEVICE_UNTRUSTED_HIGH_VALUE',
          category: 'DEVICE',
          points: 15,
          maxPoints: 15,
          description: 'High-value transfer from an unverified shared device.',
        },
        {
          code: 'CONTEXT_RECENT_PROFILE_CHANGE',
          category: 'PROFILE_CHANGE',
          points: 10,
          maxPoints: 10,
          description: 'Beneficiary added 3 hours prior to transfer.',
        },
      ],
      explanations: [
        'High risk indicator: large transfer to a newly added shared beneficiary from an unverified device.',
      ],
      supportingEventIds: [],
      createdAt: hoursAgo(3),
    },
  });

  const ra5 = await prisma.riskAssessment.create({
    data: {
      customerId: c5.id,
      transactionId: tx5.id,
      riskScore: 94,
      riskLevel: RiskLevel.CRITICAL,
      triggeredSignals: [
        {
          code: 'AMOUNT_EXTREME_DEVIATION',
          category: 'AMOUNT',
          points: 20,
          maxPoints: 20,
          description: 'INR 1,25,000 is 10.4x higher than customer average (INR 12,000).',
        },
        {
          code: 'DEVICE_UNREGISTERED',
          category: 'DEVICE',
          points: 15,
          maxPoints: 15,
          description: 'High-value transfer from an unrecognized device.',
        },
        {
          code: 'IP_NEW_UNSEEN_ADDRESS',
          category: 'IP_NETWORK',
          points: 15,
          maxPoints: 15,
          description: 'Transfer originated from an unfamiliar foreign network.',
        },
        {
          code: 'LOCATION_COUNTRY_MISMATCH_PROFILE',
          category: 'LOCATION',
          points: 10,
          maxPoints: 10,
          description: 'Transfer location (Germany) differs from home country (India).',
        },
        {
          code: 'CONTEXT_RECENT_PROFILE_CHANGE',
          category: 'PROFILE_CHANGE',
          points: 10,
          maxPoints: 10,
          description: 'Account details changed 35 minutes before transfer.',
        },
      ],
      explanations: [
        'Critical risk indicator: blocked high-value overseas transfer following immediate profile edits.',
      ],
      supportingEventIds: [],
      createdAt: minsAgo(25),
    },
  });

  // 7. 2 Active Fraud Alerts (1 HIGH, 1 CRITICAL)
  const alert1 = await prisma.fraudAlert.create({
    data: {
      customerId: c4.id,
      riskAssessmentId: ra4.id,
      transactionId: tx4.id,
      title: 'High-Value Transfer to Shared Beneficiary',
      description:
        'Flagged INR 68,500 IMPS transfer to beneficiary ACC-7741-9920 from an unverified shared device.',
      riskScore: 74,
      riskLevel: RiskLevel.HIGH,
      status: AlertStatus.OPEN,
      assignedToId: investigatorUser.id,
    },
  });

  const alert2 = await prisma.fraudAlert.create({
    data: {
      customerId: c5.id,
      riskAssessmentId: ra5.id,
      transactionId: tx5.id,
      title: 'Blocked Overseas Transfer & Rapid Profile Change',
      description:
        'Blocked INR 1,25,000 IMPS transfer from Frankfurt immediately after beneficiary changes.',
      riskScore: 94,
      riskLevel: RiskLevel.CRITICAL,
      status: AlertStatus.OPEN,
      assignedToId: investigatorUser.id,
    },
  });

  // 8. Linked Cross-Account Relationships (CUST-003 <-> CUST-004 <-> CUST-005)
  await prisma.accountRelationship.createMany({
    data: [
      {
        sourceCustomerId: c3.id,
        targetCustomerId: c4.id,
        relationshipType: 'SHARED_DEVICE',
        sharedAttribute: 'fp-shared-android-7741',
        confidenceScore: 0.9,
      },
      {
        sourceCustomerId: c4.id,
        targetCustomerId: c5.id,
        relationshipType: 'SHARED_BENEFICIARY',
        sharedAttribute: SHARED_MULE_ACC,
        confidenceScore: 0.88,
      },
      {
        sourceCustomerId: c3.id,
        targetCustomerId: c5.id,
        relationshipType: 'SHARED_BENEFICIARY',
        sharedAttribute: SHARED_MULE_ACC,
        confidenceScore: 0.85,
      },
    ],
  });

  // 9. 2 Investigation Cases with Notes
  await prisma.investigationCase.create({
    data: {
      caseNumber: 'CASE-2026-1001',
      customerId: c4.id,
      assignedToId: investigatorUser.id,
      title: 'Shared Beneficiary Transfer Review — Vikram Deshmukh',
      summary:
        'Flagged IMPS transfer of INR 68,500 to shared beneficiary ACC-7741-9920 linked across three accounts.',
      status: CaseStatus.OPEN,
      priority: RiskLevel.HIGH,
      notes: {
        create: {
          authorId: investigatorUser.id,
          content:
            'Reviewing linked device and beneficiary overlap with accounts CUST-003 and CUST-005.',
        },
      },
    },
  });

  await prisma.investigationCase.create({
    data: {
      caseNumber: 'CASE-2026-1002',
      customerId: c5.id,
      assignedToId: investigatorUser.id,
      title: 'Suspected Account Takeover — Meera Nair',
      summary:
        'Blocked INR 1,25,000 transfer from Germany shortly after beneficiary addition and rapid session activity.',
      status: CaseStatus.IN_PROGRESS,
      priority: RiskLevel.CRITICAL,
      notes: {
        create: {
          authorId: adminUser.id,
          content:
            'Outbound transfer held automatically. Customer verification call scheduled.',
        },
      },
    },
  });

  await prisma.auditLog.createMany({
    data: [
      {
        userId: adminUser.id,
        action: 'WORKSPACE_INITIALIZED',
        entityType: 'System',
        entityId: 'STARTER-5',
        details: { customers: 5, transactions: 5, alerts: 2, cases: 2 },
        ipAddress: '127.0.0.1',
      },
      {
        userId: investigatorUser.id,
        action: 'ALERT_ASSIGNED',
        entityType: 'FraudAlert',
        entityId: alert2.id,
        details: { riskLevel: 'CRITICAL', alertId: alert1.id },
        ipAddress: '127.0.0.1',
      },
    ],
  });

  console.log('✅ Database purged and seeded with strictly 5 working records!');
  console.log('   - Staff: 3 (admin@riskpulse.io, investigator@riskpulse.io, analyst@riskpulse.io)');
  console.log('   - Customers: 5 | Transactions: 5 | RiskAssessments: 5 | Alerts: 2 | Cases: 2');
  console.log(`   - Analyst account ready: ${analystUser.email}`);
}

main()
  .catch((error) => {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
