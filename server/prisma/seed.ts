import crypto from 'crypto';
import zlib from 'zlib';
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

const VERIFICATION_DISCLAIMER =
  'AI facial comparison and passive single-frame presentation cues are probabilistic investigative indicators—not active 3D challenge-response liveness and never standalone legal proof of identity.';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a lightweight, valid 96x96 RGB PNG portrait placeholder data URI
 * so seeded customers carry real image/png reference thumbnails in PostgreSQL.
 */
function buildSeedReferencePortraitPng(
  bgRgb: [number, number, number],
  skinRgb: [number, number, number],
  shirtRgb: [number, number, number]
): string {
  const width = 96;
  const height = 96;
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter: None
    for (let x = 0; x < width; x += 1) {
      let r = bgRgb[0];
      let g = bgRgb[1];
      let b = bgRgb[2];

      // Shoulders / torso ellipse
      const sx = (x - 48) / 34;
      const sy = (y - 94) / 30;
      if (sx * sx + sy * sy <= 1) {
        [r, g, b] = shirtRgb;
      }

      // Neck
      if (x >= 41 && x <= 55 && y >= 54 && y <= 70) {
        [r, g, b] = skinRgb;
      }

      // Head oval
      const hx = (x - 48) / 19;
      const hy = (y - 38) / 23;
      if (hx * hx + hy * hy <= 1) {
        [r, g, b] = skinRgb;
        // Subtle eyes
        const leftEye = (x - 41) ** 2 + (y - 36) ** 2 <= 4;
        const rightEye = (x - 55) ** 2 + (y - 36) ** 2 <= 4;
        if (leftEye || rightEye) {
          r = 38;
          g = 34;
          b = 32;
        }
        // Subtle mouth
        if (y >= 48 && y <= 49 && x >= 43 && x <= 53) {
          r = 148;
          g = 90;
          b = 82;
        }
      }

      // Hair cap
      const hairX = (x - 48) / 20;
      const hairY = (y - 25) / 14;
      if (hairX * hairX + hairY * hairY <= 1 && y < 31) {
        r = 36;
        g = 32;
        b = 30;
      }

      const idx = rowStart + 1 + x * 3;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);

  return `data:image/png;base64,${png.toString('base64')}`;
}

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
  //    with realistic enrolled reference faces and varied verification states:
  //    - CUST-001: Verified (reference face + live camera match & liveness verified)
  //    - CUST-002 & CUST-003: Enrolled reference faces awaiting live verification
  //    - CUST-004: Review required (static upload + partial match discrepancy)
  //    - CUST-005: Failed (low facial consistency + screen-replay cues matching critical alert)
  const c1 = await prisma.customer.create({
    data: {
      externalId: 'CUST-001',
      fullName: 'Ananya Iyer',
      email: 'ananya.iyer@fintech.in',
      phone: '+919845010001',
      kycStatus: KycStatus.VERIFIED,
      referenceFaceImage: buildSeedReferencePortraitPng(
        [232, 238, 246],
        [222, 179, 148],
        [45, 92, 128]
      ),
      faceDetectionStatus: 'VERIFIED',
      faceMatchStatus: 'VERIFIED',
      faceMatchScore: 95,
      livenessStatus: 'VERIFIED',
      verificationSummary:
        'Single-frame live camera check matched the enrolled reference photo (95/100) with natural lighting and no presentation anomalies.',
      verificationDetailsJson: {
        captureMode: 'LIVE_CAMERA',
        failedChecks: [],
        inconclusiveChecks: [],
        lightingNotes: 'Even frontal indoor lighting with clear facial detail.',
        occlusionNotes: 'No glasses, mask, or framing obstruction observed.',
        passiveCueNotes: 'Natural skin texture and background depth; no screen glare or printed border cues.',
        disclaimer: VERIFICATION_DISCLAIMER,
        modelUsed: 'gemini-2.5-flash',
        evaluatedAt: daysAgo(5).toISOString(),
      },
      lastVerifiedAt: daysAgo(5),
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
      referenceFaceImage: buildSeedReferencePortraitPng(
        [236, 241, 235],
        [208, 162, 130],
        [63, 102, 82]
      ),
      faceDetectionStatus: 'VERIFIED',
      faceMatchStatus: 'NOT_AVAILABLE',
      faceMatchScore: null,
      livenessStatus: 'NOT_AVAILABLE',
      verificationSummary:
        'Reference face enrolled during onboarding. Live face matching and liveness check have not yet been executed.',
      verificationDetailsJson: {
        captureMode: 'ENROLLMENT',
        failedChecks: [],
        inconclusiveChecks: [
          'Reference face enrolled; run a live verification check to complete face matching and liveness assessment.',
        ],
        lightingNotes: 'Clear frontal onboarding photograph.',
        occlusionNotes: 'Unobstructed face.',
        passiveCueNotes: null,
        disclaimer: VERIFICATION_DISCLAIMER,
        modelUsed: 'gemini-2.5-flash',
        evaluatedAt: daysAgo(12).toISOString(),
      },
      lastVerifiedAt: null,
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
      kycStatus: KycStatus.PENDING,
      referenceFaceImage: buildSeedReferencePortraitPng(
        [244, 237, 231],
        [226, 186, 155],
        [156, 86, 56]
      ),
      faceDetectionStatus: 'VERIFIED',
      faceMatchStatus: 'NOT_AVAILABLE',
      faceMatchScore: null,
      livenessStatus: 'NOT_AVAILABLE',
      verificationSummary:
        'Reference face photo passed enrollment quality check. Customer verification check is pending completion.',
      verificationDetailsJson: {
        captureMode: 'ENROLLMENT',
        failedChecks: [],
        inconclusiveChecks: [
          'Reference face enrolled; run a live verification check to complete face matching and liveness assessment.',
        ],
        lightingNotes: 'Balanced natural lighting.',
        occlusionNotes: 'No obstruction detected.',
        passiveCueNotes: null,
        disclaimer: VERIFICATION_DISCLAIMER,
        modelUsed: 'gemini-2.5-flash',
        evaluatedAt: daysAgo(2).toISOString(),
      },
      lastVerifiedAt: null,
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
      referenceFaceImage: buildSeedReferencePortraitPng(
        [242, 238, 228],
        [196, 150, 118],
        [124, 78, 44]
      ),
      faceDetectionStatus: 'VERIFIED',
      faceMatchStatus: 'REVIEW_REQUIRED',
      faceMatchScore: 68,
      livenessStatus: 'REVIEW_REQUIRED',
      verificationSummary:
        'Verification check flagged for manual review (68/100 similarity indicator) due to off-angle lighting and static photo submission prior to the high-value shared-beneficiary transfer.',
      verificationDetailsJson: {
        captureMode: 'UPLOADED_PHOTO',
        failedChecks: [],
        inconclusiveChecks: [
          'Facial comparison score (68/100) requires manual investigator review.',
          'Static photo upload evaluated for passive cues only; live camera capture or out-of-band confirmation is recommended for liveness.',
        ],
        lightingNotes: 'Uneven side shadow reduced facial landmark clarity.',
        occlusionNotes: 'Slight head tilt and eyeglass reflection.',
        passiveCueNotes: 'No obvious spoofing border, but static upload cannot establish live presence.',
        disclaimer: VERIFICATION_DISCLAIMER,
        modelUsed: 'gemini-2.5-flash',
        evaluatedAt: hoursAgo(2).toISOString(),
      },
      lastVerifiedAt: hoursAgo(2),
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
      kycStatus: KycStatus.REJECTED,
      referenceFaceImage: buildSeedReferencePortraitPng(
        [245, 233, 234],
        [214, 170, 140],
        [142, 48, 58]
      ),
      faceDetectionStatus: 'VERIFIED',
      faceMatchStatus: 'FAILED',
      faceMatchScore: 29,
      livenessStatus: 'FAILED',
      verificationSummary:
        'Identity verification failed (29/100 similarity indicator) during step-up check following the blocked Frankfurt transfer, with visible screen-glare presentation cues.',
      verificationDetailsJson: {
        captureMode: 'LIVE_CAMERA',
        failedChecks: [
          'Facial comparison score (29/100) indicates low visual consistency with the enrolled reference photo.',
          'Passive presentation check detected screen-glare and moiré replay artifacts consistent with a photo shown on a display.',
        ],
        inconclusiveChecks: [
          'Direct out-of-band callback to customer’s registered phone is required to confirm account control.',
        ],
        lightingNotes: 'Harsh rectangular backlight glare across upper frame.',
        occlusionNotes: 'No mask, but screen reflection obscured eye region.',
        passiveCueNotes: 'Detected display moiré pattern and reflective edge consistent with screen replay.',
        disclaimer: VERIFICATION_DISCLAIMER,
        modelUsed: 'gemini-2.5-flash',
        evaluatedAt: minsAgo(18).toISOString(),
      },
      lastVerifiedAt: minsAgo(18),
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
