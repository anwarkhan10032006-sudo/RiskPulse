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

  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {
    // non-JSON response (e.g. HTML)
  }
  return { status: res.status, body };
}

async function run(): Promise<void> {
  console.log(
    `\n🔎 Running RiskPulse Full-Feature E2E Suite against ${BASE_ORIGIN}\n`
  );
  let socket: Socket | null = null;
  const suffix = Date.now();

  try {
    // 1. Root, Health, Swagger UI & OpenAPI JSON
    const rootRes = await fetch(`${BASE_ORIGIN}/`);
    const rootJson = (await rootRes.json()) as any;
    record(
      '1a. GET / (Root Status)',
      rootRes.status === 200 && rootJson?.success === true,
      `service=${rootJson?.service}`
    );

    const health = await apiRequest('/health');
    record(
      '1b. GET /api/health',
      health.status === 200 && health.body?.data?.database === 'connected',
      `status=${health.status}, db=${health.body?.data?.database}`
    );

    const docsHtml = await apiRequest<string>('/docs');
    record(
      '1c. GET /api/docs (Swagger UI)',
      docsHtml.status === 200 &&
        typeof docsHtml.body === 'string' &&
        docsHtml.body.includes('swagger-ui'),
      `status=${docsHtml.status}`
    );

    const docsJson = await apiRequest('/docs.json');
    record(
      '1d. GET /api/docs.json (OpenAPI 3.0.3)',
      docsJson.status === 200 && docsJson.body?.openapi === '3.0.3',
      `paths=${Object.keys(docsJson.body?.paths || {}).length}`
    );

    // 2. Auth & RBAC (ADMIN + ANALYST)
    const adminEmail = `e2e.admin.${suffix}@riskpulse.test`;
    const analystEmail = `e2e.analyst.${suffix}@riskpulse.test`;
    const testPassword = 'Password123!';

    const adminReg = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'E2E Admin',
        email: adminEmail,
        password: testPassword,
        role: 'ADMIN',
      }),
    });
    record(
      '2a. POST /api/auth/register (ADMIN)',
      adminReg.status === 201 && Boolean(adminReg.body?.data?.token),
      `status=${adminReg.status}`
    );

    const adminLogin = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: adminEmail, password: testPassword }),
    });
    const adminToken: string = adminLogin.body?.data?.token;
    record(
      '2b. POST /api/auth/login',
      adminLogin.status === 200 && Boolean(adminToken),
      `role=${adminLogin.body?.data?.user?.role}`
    );

    const meRes = await apiRequest('/auth/me', {}, adminToken);
    record(
      '2c. GET /api/auth/me',
      meRes.status === 200 && meRes.body?.data?.user?.email === adminEmail,
      `email=${meRes.body?.data?.user?.email}`
    );

    const analystReg = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'E2E Analyst',
        email: analystEmail,
        password: testPassword,
        role: 'ANALYST',
      }),
    });
    const analystToken: string = analystReg.body?.data?.token;
    record(
      '2d. POST /api/auth/register (ANALYST)',
      analystReg.status === 201 && Boolean(analystToken),
      `role=${analystReg.body?.data?.user?.role}`
    );

    // 3. Socket.IO Authenticated Handshake
    let receivedCreatedAlert: any = null;
    let receivedUpdatedAlert: any = null;
    let resolveCreated: ((v: any) => void) | null = null;
    let resolveUpdated: ((v: any) => void) | null = null;
    const createdPromise = new Promise<any>((r) => (resolveCreated = r));
    const updatedPromise = new Promise<any>((r) => (resolveUpdated = r));

    socket = io(BASE_ORIGIN, {
      auth: { token: adminToken },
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
          '3. Socket.IO JWT Handshake',
          true,
          `rooms=${(payload?.rooms || []).join(',')}`
        );
        resolve();
      });
      socket!.on('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    socket.on('alert:created', (payload) => {
      receivedCreatedAlert = payload;
      if (resolveCreated) resolveCreated(payload);
    });
    socket.on('alert:updated', (payload) => {
      receivedUpdatedAlert = payload;
      if (resolveUpdated) resolveUpdated(payload);
    });

    // 4. Customer Management & Profile
    const custRes = await apiRequest(
      '/customers',
      {
        method: 'POST',
        body: JSON.stringify({
          externalId: `E2E-CUST-${suffix}`,
          fullName: 'E2E Primary Customer',
          email: `e2e.cust.${suffix}@riskpulse.test`,
          phone: '+919900011001',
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
      adminToken
    );
    const customerId: string = custRes.body?.data?.customer?.id;
    record(
      '4a. POST /api/customers',
      custRes.status === 201 && Boolean(customerId),
      `customerId=${customerId}`
    );

    const listCust = await apiRequest(
      `/customers?search=${encodeURIComponent(`E2E-CUST-${suffix}`)}`,
      {},
      adminToken
    );
    record(
      '4b. GET /api/customers',
      listCust.status === 200 && (listCust.body?.data?.items?.length ?? 0) >= 1,
      `matched=${listCust.body?.data?.items?.length}`
    );

    // 5. Device Registration & ECDSA P-256 Challenge Verification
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
          fingerprintHash: `fp-e2e-${suffix}`,
          deviceName: 'E2E Verified Pixel',
          os: 'Android 15',
          browser: 'Chrome',
          isTrusted: true,
          publicKey,
          algorithm: 'ECDSA-P256',
        }),
      },
      adminToken
    );
    const deviceId: string = devRes.body?.data?.device?.id;
    record(
      '5a. POST /api/devices/register (ECDSA P-256)',
      devRes.status === 201 && Boolean(deviceId),
      `deviceId=${deviceId}`
    );

    const challenge = `challenge-${suffix}`;
    const signatureBase64 = crypto
      .sign('sha256', Buffer.from(challenge, 'utf8'), privateKey)
      .toString('base64');

    const verifyRes = await apiRequest(
      '/devices/verify',
      {
        method: 'POST',
        body: JSON.stringify({ deviceId, challenge, signatureBase64 }),
      },
      adminToken
    );
    record(
      '5b. POST /api/devices/verify',
      verifyRes.status === 200 && verifyRes.body?.data?.verified === true,
      `verified=${verifyRes.body?.data?.verified}, alg=${verifyRes.body?.data?.algorithm}`
    );

    // 6. Behavioural Telemetry & Privacy Guard
    const behRes = await apiRequest(
      '/behaviour/events',
      {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          deviceId,
          eventType: 'PAYMENT_REVIEW',
          actionCategory: 'PAYMENT_FLOW',
          durationMs: 1650,
          metadata: { screen: 'transfer_confirm' },
        }),
      },
      adminToken
    );
    record(
      '6a. POST /api/behaviour/events (Valid)',
      behRes.status === 201 && behRes.body?.data?.ingestedCount === 1,
      `ingested=${behRes.body?.data?.ingestedCount}`
    );

    const forbiddenBeh = await apiRequest(
      '/behaviour/events',
      {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          eventType: 'LOGIN',
          actionCategory: 'AUTH',
          metadata: { password: 'secret' },
        }),
      },
      adminToken
    );
    record(
      '6b. POST /api/behaviour/events (Privacy Guard 400)',
      forbiddenBeh.status === 400,
      `status=${forbiddenBeh.status}`
    );

    // 7. Transaction Risk Engine (LOW -> MEDIUM -> HIGH/CRITICAL + Z-score)
    // 7a. 3 completed baseline LOW-risk transactions (enables Z-score detector >= 3 samples)
    let lowTx: any = null;
    for (let i = 0; i < 3; i++) {
      lowTx = await apiRequest(
        '/transactions',
        {
          method: 'POST',
          body: JSON.stringify({
            customerId,
            deviceId,
            amount: 4200 + i * 200,
            currency: 'INR',
            channel: 'UPI',
            ipAddress: '49.37.200.10',
            location: 'Bengaluru',
            country: 'India',
            latitude: 12.9716,
            longitude: 77.5946,
            timestamp: new Date(Date.now() - (90 - i * 25) * 60_000).toISOString(),
          }),
        },
        adminToken
      );
    }
    record(
      '7a. Transaction Risk Engine (LOW -> COMPLETED)',
      lowTx?.status === 201 &&
        lowTx?.body?.data?.riskAssessment?.riskLevel === 'LOW' &&
        lowTx?.body?.data?.transaction?.status === 'COMPLETED',
      `score=${lowTx?.body?.data?.riskAssessment?.riskScore}, status=${lowTx?.body?.data?.transaction?.status}`
    );

    // 7b. MEDIUM-risk transaction (new IP + country mismatch + high amount = ~39-45)
    const medTx = await apiRequest(
      '/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          deviceId,
          amount: 16000,
          currency: 'INR',
          channel: 'NEFT',
          ipAddress: '103.88.12.99',
          location: 'Dubai',
          country: 'UAE',
        }),
      },
      adminToken
    );
    record(
      '7b. Transaction Risk Engine (MEDIUM)',
      medTx.status === 201 &&
        ['MEDIUM', 'HIGH'].includes(medTx.body?.data?.riskAssessment?.riskLevel),
      `score=${medTx.body?.data?.riskAssessment?.riskScore}, level=${medTx.body?.data?.riskAssessment?.riskLevel}`
    );

    // 7c. CRITICAL-risk burst (velocity + extreme amount + unregistered device + unseen IP + impossible travel + Z-score)
    let critTx: any = null;
    for (let i = 0; i < 3; i++) {
      critTx = await apiRequest(
        '/transactions',
        {
          method: 'POST',
          body: JSON.stringify({
            customerId,
            amount: 75000,
            currency: 'INR',
            channel: 'IMPS',
            ipAddress: `185.220.101.${20 + i}`,
            location: 'Frankfurt',
            country: 'Germany',
            latitude: 50.1109,
            longitude: 8.6821,
          }),
        },
        adminToken
      );
    }
    const critSignals: any[] =
      critTx?.body?.data?.riskAssessment?.triggeredSignals || [];
    const hasZScoreSignal = critSignals.some(
      (s) => s.code === 'STATISTICAL_OUTLIER'
    );
    record(
      '7c. Transaction Risk Engine (CRITICAL -> BLOCKED + Z-Score)',
      critTx?.status === 201 &&
        critTx?.body?.data?.riskAssessment?.riskLevel === 'CRITICAL' &&
        critTx?.body?.data?.transaction?.status === 'BLOCKED' &&
        hasZScoreSignal,
      `score=${critTx?.body?.data?.riskAssessment?.riskScore}, status=${critTx?.body?.data?.transaction?.status}, zScoreSignal=${hasZScoreSignal}`
    );

    // 8. Real-Time Alerts & RBAC
    await Promise.race([
      createdPromise,
      new Promise((r) => setTimeout(r, 3000)),
    ]);
    record(
      '8a. Live Socket.IO alert:created',
      Boolean(receivedCreatedAlert?.alert?.id),
      `alertId=${receivedCreatedAlert?.alert?.id}`
    );

    const alertsList = await apiRequest(
      `/alerts?customerId=${encodeURIComponent(customerId)}`,
      {},
      adminToken
    );
    const alertId: string =
      critTx?.body?.data?.alert?.id || alertsList.body?.data?.items?.[0]?.id;
    record(
      '8b. GET /api/alerts',
      alertsList.status === 200 && Boolean(alertId),
      `count=${alertsList.body?.data?.items?.length}, alertId=${alertId}`
    );

    // RBAC check: ANALYST must get 403 on resolve
    const rbacDenied = await apiRequest(
      `/alerts/${alertId}/resolve`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: 'RESOLVED' }),
      },
      analystToken
    );
    record(
      '8c. RBAC Enforcement (ANALYST 403 on Alert Resolve)',
      rbacDenied.status === 403,
      `status=${rbacDenied.status}`
    );

    const ackRes = await apiRequest(
      `/alerts/${alertId}/acknowledge`,
      { method: 'PATCH' },
      adminToken
    );
    record(
      '8d. PATCH /api/alerts/:id/acknowledge',
      ackRes.status === 200 &&
        ackRes.body?.data?.alert?.status === 'ACKNOWLEDGED',
      `status=${ackRes.body?.data?.alert?.status}`
    );

    const resolveRes = await apiRequest(
      `/alerts/${alertId}/resolve`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'RESOLVED',
          resolutionNote: 'Verified during automated E2E run.',
        }),
      },
      adminToken
    );
    record(
      '8e. PATCH /api/alerts/:id/resolve (ADMIN)',
      resolveRes.status === 200 &&
        resolveRes.body?.data?.alert?.status === 'RESOLVED',
      `status=${resolveRes.body?.data?.alert?.status}`
    );

    await Promise.race([
      updatedPromise,
      new Promise((r) => setTimeout(r, 3000)),
    ]);
    record(
      '8f. Live Socket.IO alert:updated',
      Boolean(receivedUpdatedAlert?.alert?.id),
      `alertId=${receivedUpdatedAlert?.alert?.id}, status=${receivedUpdatedAlert?.alert?.status}`
    );

    // 9. Cross-Account Network Graph (create 2nd customer sharing IP)
    const cust2Res = await apiRequest(
      '/customers',
      {
        method: 'POST',
        body: JSON.stringify({
          externalId: `E2E-LINKED-${suffix}`,
          fullName: 'E2E Linked Customer',
          email: `e2e.linked.${suffix}@riskpulse.test`,
          phone: '+919900011002',
          profile: { country: 'India', averageTransactionAmount: 5000 },
        }),
      },
      adminToken
    );
    const linkedCustomerId: string = cust2Res.body?.data?.customer?.id;
    await apiRequest(
      '/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          customerId: linkedCustomerId,
          amount: 4000,
          currency: 'INR',
          channel: 'UPI',
          ipAddress: '49.37.200.10',
          country: 'India',
        }),
      },
      adminToken
    );

    const netRes = await apiRequest(`/network/${customerId}`, {}, adminToken);
    record(
      '9. GET /api/network/:customerId (Nodes, Edges & Disclaimer)',
      netRes.status === 200 &&
        (netRes.body?.data?.nodes?.length ?? 0) >= 2 &&
        (netRes.body?.data?.edges?.length ?? 0) >= 1 &&
        netRes.body?.data?.metadata?.isStandaloneProofOfFraud === false,
      `nodes=${netRes.body?.data?.nodes?.length}, edges=${netRes.body?.data?.edges?.length}`
    );

    // 10. Investigation Cases (Create, Get, Patch, Note, Feedback)
    const caseCreate = await apiRequest(
      '/cases',
      {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          title: 'E2E Impossible Travel Investigation',
          summary: 'Automated E2E verification case for Frankfurt IMPS burst.',
          priority: 'CRITICAL',
        }),
      },
      adminToken
    );
    const caseId: string = caseCreate.body?.data?.case?.id;
    record(
      '10a. POST /api/cases',
      caseCreate.status === 201 && Boolean(caseId),
      `caseNumber=${caseCreate.body?.data?.case?.caseNumber}`
    );

    const casePatch = await apiRequest(
      `/cases/${caseId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: 'IN_PROGRESS' }),
      },
      adminToken
    );
    record(
      '10b. PATCH /api/cases/:id',
      casePatch.status === 200 &&
        casePatch.body?.data?.case?.status === 'IN_PROGRESS',
      `status=${casePatch.body?.data?.case?.status}`
    );

    const noteRes = await apiRequest(
      `/cases/${caseId}/notes`,
      {
        method: 'POST',
        body: JSON.stringify({ content: 'Customer confirmed unauthorized transfer.' }),
      },
      adminToken
    );
    record(
      '10c. POST /api/cases/:id/notes',
      noteRes.status === 201 && Boolean(noteRes.body?.data?.note?.id),
      `noteId=${noteRes.body?.data?.note?.id}`
    );

    const fbRes = await apiRequest(
      `/cases/${caseId}/feedback`,
      {
        method: 'POST',
        body: JSON.stringify({
          isTruePositive: true,
          reason: 'Confirmed unauthorized foreign transfer.',
          alertId,
        }),
      },
      adminToken
    );
    record(
      '10d. POST /api/cases/:id/feedback',
      fbRes.status === 201 && fbRes.body?.data?.feedback?.isTruePositive === true,
      `feedbackId=${fbRes.body?.data?.feedback?.id}`
    );

    // 11. Dashboard Aggregations (All 5 endpoints)
    const [dOverview, dDist, dTrends, dRecent, dActivity] = await Promise.all([
      apiRequest('/dashboard/overview', {}, adminToken),
      apiRequest('/dashboard/risk-distribution', {}, adminToken),
      apiRequest('/dashboard/transaction-trends?days=7', {}, adminToken),
      apiRequest('/dashboard/recent-alerts', {}, adminToken),
      apiRequest('/dashboard/activity', {}, adminToken),
    ]);

    record(
      '11a. GET /api/dashboard/overview',
      dOverview.status === 200 && dOverview.body?.success === true,
      `customers=${dOverview.body?.data?.totalCustomers}, txns=${dOverview.body?.data?.totalTransactions}`
    );
    record(
      '11b. GET /api/dashboard/risk-distribution',
      dDist.status === 200 && dDist.body?.success === true,
      `CRITICAL=${dDist.body?.data?.customers?.CRITICAL}`
    );
    record(
      '11c. GET /api/dashboard/transaction-trends',
      dTrends.status === 200 && (dTrends.body?.data?.series?.length ?? 0) > 0,
      `points=${dTrends.body?.data?.series?.length}`
    );
    record(
      '11d. GET /api/dashboard/recent-alerts',
      dRecent.status === 200 && Array.isArray(dRecent.body?.data?.alerts),
      `count=${dRecent.body?.data?.alerts?.length}`
    );
    record(
      '11e. GET /api/dashboard/activity',
      dActivity.status === 200 && Array.isArray(dActivity.body?.data?.activity),
      `count=${dActivity.body?.data?.activity?.length}`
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
