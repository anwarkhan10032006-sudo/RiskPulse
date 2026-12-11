import crypto from 'crypto';
import dotenv from 'dotenv';
import { io, Socket } from 'socket.io-client';

dotenv.config();

const BASE_ORIGIN =
  process.env.API_ORIGIN || `http://localhost:${process.env.PORT || 5000}`;
const API_BASE = `${BASE_ORIGIN}/api`;

interface CheckResult {
  step: string;
  passed: boolean;
  detail: string;
}

const results: CheckResult[] = [];

function record(step: string, passed: boolean, detail: string): void {
  results.push({ step, passed, detail });
  const icon = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${icon} | ${step} -> ${detail}`);
}

async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<{ status: number; body: T }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const body = (await res.json()) as T;
  return { status: res.status, body };
}

async function run(): Promise<void> {
  console.log(`\n🔎 Running RiskPulse E2E Verification against ${BASE_ORIGIN}\n`);
  let socket: Socket | null = null;

  try {
    // 1. Health & OpenAPI Docs
    const health = await apiRequest('/health');
    record(
      '1a. GET /api/health',
      health.status === 200 && health.body.success === true,
      `status=${health.status}, db=${health.body?.data?.database}`
    );

    const docs = await apiRequest('/docs.json');
    record(
      '1b. GET /api/docs.json',
      docs.status === 200 && docs.body.openapi === '3.0.3',
      `openapi=${docs.body?.openapi}, paths=${Object.keys(docs.body?.paths || {}).length}`
    );

    // 2. Authenticate as admin@riskpulse.io (register fallback if DB not yet seeded)
    let login = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'admin@riskpulse.io',
        password: 'Password123!',
      }),
    });

    if (login.status !== 200) {
      login = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Demo Admin [SYNTHETIC DEMO]',
          email: 'admin@riskpulse.io',
          password: 'Password123!',
          role: 'ADMIN',
        }),
      });
    }

    const token: string | undefined = login.body?.data?.token;
    record(
      '2a. Auth Login (admin@riskpulse.io)',
      Boolean(token),
      token ? 'JWT acquired' : `Failed with status ${login.status}`
    );
    if (!token) throw new Error('Cannot proceed without JWT');

    // Open authenticated Socket.IO client connection
    let receivedRealtimeAlert: any = null;
    let alertResolve: ((val: any) => void) | null = null;
    const alertPromise = new Promise<any>((resolve) => {
      alertResolve = resolve;
    });

    socket = io(BASE_ORIGIN, {
      auth: { token },
      transports: ['websocket'],
      timeout: 5000,
    });

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Socket.IO handshake timed out')),
        5000
      );
      socket!.on('socket:connected', (payload) => {
        clearTimeout(timer);
        record(
          '2b. Socket.IO JWT Handshake',
          true,
          `Joined rooms: ${(payload?.rooms || []).join(', ')}`
        );
        resolve();
      });
      socket!.on('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    socket.on('alert:created', (payload) => {
      receivedRealtimeAlert = payload;
      if (alertResolve) alertResolve(payload);
    });

    // 3. Create temporary test customer + ECDSA P-256 device registration & challenge verification
    const suffix = Date.now();
    const custRes = await apiRequest(
      '/customers',
      {
        method: 'POST',
        body: JSON.stringify({
          externalId: `E2E-DEMO-${suffix}`,
          fullName: `E2E Verification Customer [SYNTHETIC DEMO]`,
          email: `e2e.${suffix}@riskpulse.example`,
          phone: '+919900099000',
          kycStatus: 'VERIFIED',
          profile: {
            city: 'Bengaluru',
            country: 'India',
            expectedMonthlyVolume: 50000,
            averageTransactionAmount: 5000,
            preferredCurrency: 'INR',
          },
        }),
      },
      token
    );

    const customerId: string = custRes.body?.data?.customer?.id;
    record(
      '3a. POST /api/customers',
      custRes.status === 201 && Boolean(customerId),
      `customerId=${customerId}`
    );

    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const devRes = await apiRequest(
      '/devices/register',
      {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          fingerprintHash: `fp-e2e-device-${suffix}`,
          deviceName: 'E2E Trusted Device [SYNTHETIC DEMO]',
          os: 'iOS 18',
          browser: 'Safari',
          isTrusted: true,
          publicKey,
          algorithm: 'ECDSA-P256',
        }),
      },
      token
    );

    const deviceId: string = devRes.body?.data?.device?.id;
    record(
      '3b. POST /api/devices/register (ECDSA P-256)',
      devRes.status === 201 && Boolean(deviceId),
      `deviceId=${deviceId}`
    );

    const challenge = `e2e-challenge-${suffix}`;
    const signatureBase64 = crypto
      .sign('sha256', Buffer.from(challenge, 'utf8'), privateKey)
      .toString('base64');

    const verifyRes = await apiRequest(
      '/devices/verify',
      {
        method: 'POST',
        body: JSON.stringify({ deviceId, challenge, signatureBase64 }),
      },
      token
    );

    record(
      '3c. POST /api/devices/verify',
      verifyRes.status === 200 && verifyRes.body?.data?.verified === true,
      `verified=${verifyRes.body?.data?.verified}, alg=${verifyRes.body?.data?.algorithm}`
    );

    // 4a. Normal LOW-risk transaction
    const normalTx = await apiRequest(
      '/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          deviceId,
          amount: 4200,
          currency: 'INR',
          channel: 'UPI',
          ipAddress: '49.37.200.10',
          location: 'Bengaluru',
          country: 'India',
          latitude: 12.9716,
          longitude: 77.5946,
        }),
      },
      token
    );

    record(
      '4a. Normal Transaction (LOW risk)',
      normalTx.status === 201 &&
        normalTx.body?.data?.riskAssessment?.riskLevel === 'LOW',
      `score=${normalTx.body?.data?.riskAssessment?.riskScore}, level=${normalTx.body?.data?.riskAssessment?.riskLevel}`
    );

    // 4b. High-risk anomalous burst (unregistered device, unseen foreign IP, impossible travel, 12x amount)
    let highRiskTx: any = null;
    for (let i = 1; i <= 2; i++) {
      highRiskTx = await apiRequest(
        '/transactions',
        {
          method: 'POST',
          body: JSON.stringify({
            customerId,
            amount: 60000,
            currency: 'INR',
            channel: 'IMPS',
            ipAddress: `185.220.101.${10 + i}`,
            location: 'Frankfurt',
            country: 'Germany',
            latitude: 50.1109,
            longitude: 8.6821,
          }),
        },
        token
      );
    }

    const highLevel = highRiskTx?.body?.data?.riskAssessment?.riskLevel;
    const highScore = highRiskTx?.body?.data?.riskAssessment?.riskScore;
    record(
      '4b. Anomalous Transaction (HIGH/CRITICAL risk)',
      highRiskTx?.status === 201 &&
        (highLevel === 'HIGH' || highLevel === 'CRITICAL'),
      `score=${highScore}, level=${highLevel}, status=${highRiskTx?.body?.data?.transaction?.status}`
    );

    // Wait up to 3s for live Socket.IO alert:created broadcast
    await Promise.race([
      alertPromise,
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);

    record(
      '4c. Live Socket.IO alert:created Broadcast',
      Boolean(receivedRealtimeAlert?.alert?.id),
      receivedRealtimeAlert?.alert?.id
        ? `Received alertId=${receivedRealtimeAlert.alert.id} (${receivedRealtimeAlert.alert.riskLevel})`
        : 'Did not receive alert:created within timeout'
    );

    // 5. Network, Cases & Dashboard verification
    const [networkRes, casesRes, dashRes] = await Promise.all([
      apiRequest(`/network/${customerId}`, {}, token),
      apiRequest('/cases', {}, token),
      apiRequest('/dashboard/overview', {}, token),
    ]);

    record(
      '5a. GET /api/network/:customerId',
      networkRes.status === 200 && networkRes.body?.success === true,
      `nodes=${networkRes.body?.data?.nodes?.length}, edges=${networkRes.body?.data?.edges?.length}`
    );
    record(
      '5b. GET /api/cases',
      casesRes.status === 200 && casesRes.body?.success === true,
      `totalCases=${casesRes.body?.data?.pagination?.total}`
    );
    record(
      '5c. GET /api/dashboard/overview',
      dashRes.status === 200 && dashRes.body?.success === true,
      `totalCustomers=${dashRes.body?.data?.totalCustomers}, openAlerts=${dashRes.body?.data?.openAlerts}`
    );
  } catch (error) {
    record(
      'Fatal E2E Execution Error',
      false,
      error instanceof Error ? error.message : String(error)
    );
  } finally {
    if (socket) {
      socket.disconnect();
    }
  }

  // Summary Table
  console.log('\n============================================================');
  console.log('                 RISKPULSE E2E SUMMARY');
  console.log('============================================================');
  console.table(results);

  const failed = results.filter((r) => !r.passed);
  if (failed.length > 0) {
    console.error(`\n❌ ${failed.length} check(s) failed.`);
    process.exit(1);
  } else {
    console.log(`\n🎉 All ${results.length} E2E checks passed!`);
    process.exit(0);
  }
}

void run();
