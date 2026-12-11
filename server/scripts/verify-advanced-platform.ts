import assert from 'node:assert/strict';

const API_BASE = process.env.API_BASE_URL || 'http://localhost:5000/api';

async function api<T = unknown>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; json: { success: boolean; data: T; message?: string } }> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const json = (await res.json()) as { success: boolean; data: T; message?: string };
  return { status: res.status, json };
}

async function main() {
  console.log('\n🔬 Running Advanced RiskPulse Phases 1–5 E2E Verification...\n');

  // 1. Authenticate Admin + Analyst
  const adminLogin = await api<{ token: string }>('/auth/login', {
    method: 'POST',
    body: { email: 'admin@riskpulse.io', password: 'Password123!' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.data.token;

  const analystLogin = await api<{ token: string }>('/auth/login', {
    method: 'POST',
    body: { email: 'analyst@riskpulse.io', password: 'Password123!' },
  });
  assert.equal(analystLogin.status, 200);
  const analystToken = analystLogin.json.data.token;
  console.log('✅ 1. Authenticated Admin & Analyst JWT sessions');

  // Record baseline non-simulation customer count before running simulator
  const baseOverview = await api<{ totalCustomers: number }>('/dashboard/overview', {
    token: adminToken,
  });
  assert.equal(baseOverview.status, 200);
  const beforeCustomers = baseOverview.json.data.totalCustomers;

  // 2. Phase 1: Fraud Network Multi-Entity Graph + Depth 2 + Snapshots + Export
  const defaultNet = await api<{
    rootCustomerId: string;
    nodes: Array<{ id: string; externalId: string }>;
    entityNodes: Array<{ id: string; entityType: string }>;
    clusters: Array<{ clusterId: string }>;
    hubs: Array<{ hubId: string }>;
  }>('/network', { token: adminToken });
  assert.equal(defaultNet.status, 200);
  assert.ok(defaultNet.json.data.entityNodes.length >= defaultNet.json.data.nodes.length);

  const rootId = defaultNet.json.data.rootCustomerId;
  const snapRes = await api<{ snapshot: { id: string } }>(`/network/${rootId}/history`, {
    method: 'POST',
    token: adminToken,
    body: { title: 'Automated E2E Network Snapshot' },
  });
  assert.equal(snapRes.status, 201);

  const histRes = await api<{ items: Array<{ id: string }> }>(`/network/${rootId}/history`, {
    token: adminToken,
  });
  assert.equal(histRes.status, 200);
  assert.ok(histRes.json.data.items.some((s) => s.id === snapRes.json.data.snapshot.id));

  const expRes = await api<{ filename: string; content: string }>(
    `/network/${rootId}/export?format=csv`,
    { token: adminToken }
  );
  assert.equal(expRes.status, 200);
  assert.ok(expRes.json.data.content.includes('relationshipType'));
  console.log('✅ 2. Phase 1 Fraud Network graph, hubs/clusters, snapshot history & CSV export passed');

  // 3. Phase 2: Money Mule Detection + Configurable Risk Engine + Device Clusters
  const muleRes = await api<{ clusters: Array<{ clusterId: string; chains: unknown[] }> }>(
    '/mules',
    { token: adminToken }
  );
  assert.equal(muleRes.status, 200);
  assert.ok(muleRes.json.data.clusters.length >= 1);

  const cfgRes = await api<{
    config: { modelVersion: string };
    rules: Array<{ code: string; enabled: boolean }>;
  }>('/risk-engine/config', { token: adminToken });
  assert.equal(cfgRes.status, 200);
  assert.ok(cfgRes.json.data.rules.length >= 12);

  const devClusters = await api<{ devices: unknown[]; privacyAndSecurityNote: string }>(
    '/devices/clusters/overview',
    { token: adminToken }
  );
  assert.equal(devClusters.status, 200);
  assert.ok(devClusters.json.data.privacyAndSecurityNote.includes('ECDSA P-256'));
  console.log('✅ 3. Phase 2 Money Mule Engine, Configurable Risk Rules & Device Clusters passed');

  // 4. Phase 3: Grounded Copilot (RBAC + DB citations) & Advanced Case Management
  const analystCopilot = await api('/copilot/query', {
    method: 'POST',
    token: analystToken,
    body: { prompt: 'Summarize risk' },
  });
  assert.equal(analystCopilot.status, 403);

  const copilotRes = await api<{
    mode: string;
    facts: string[];
    citedIds: string[];
    missingEvidence: string[];
  }>('/copilot/query', {
    method: 'POST',
    token: adminToken,
    body: { prompt: 'Explain why high risk customer is flagged', customerId: 'DEMO-CUST-006' },
  });
  assert.equal(copilotRes.status, 200);
  assert.equal(copilotRes.json.data.mode, 'DETERMINISTIC_GROUNDED_ASSISTANT');
  assert.ok(copilotRes.json.data.facts.length >= 1);
  assert.ok(copilotRes.json.data.citedIds.includes('DEMO-CUST-006'));

  const assigneesRes = await api<{ assignees: Array<{ id: string }> }>(
    '/cases/assignees/list',
    { token: adminToken }
  );
  assert.equal(assigneesRes.status, 200);
  assert.ok(assigneesRes.json.data.assignees.length >= 1);

  const casesList = await api<{ items: Array<{ id: string }> }>('/cases', { token: adminToken });
  const caseId = casesList.json.data.items[0].id;
  const attRes = await api(`/cases/${caseId}/attachments`, {
    method: 'POST',
    token: adminToken,
    body: { title: 'E2E Network Snapshot', entityType: 'NETWORK', entityId: snapRes.json.data.snapshot.id },
  });
  assert.equal(attRes.status, 201);

  const reviewRes = await api(`/cases/${caseId}/review`, {
    method: 'POST',
    token: adminToken,
    body: { reviewStatus: 'APPROVED', reviewNotes: 'Verified via automated integration test' },
  });
  assert.equal(reviewRes.status, 200);

  const caseReport = await api<{ filename: string; content: string }>(`/cases/${caseId}/report`, {
    token: adminToken,
  });
  assert.equal(caseReport.status, 200);
  assert.ok(caseReport.json.data.content.includes('RiskPulse Formal Investigation Case Dossier'));
  console.log('✅ 4. Phase 3 Grounded Copilot (RBAC + DB citations) & Advanced Case Management passed');

  // 5. Phase 4: Fraud Attack Simulator (Real pipeline + DB isolation) & Alert Centre actions
  const simRes = await api<{
    summary: { peakRiskScore: number; eventsInjected: number; triggeredRuleCodes: string[] };
  }>('/simulator/run', {
    method: 'POST',
    token: adminToken,
    body: { scenarioCode: 'RAPID_VELOCITY' },
  });
  assert.equal(simRes.status, 201);
  assert.ok(simRes.json.data.summary.eventsInjected >= 5);
  assert.ok(simRes.json.data.summary.peakRiskScore >= 40);

  // Confirm genuine customer total remained completely isolated!
  const afterOverview = await api<{ totalCustomers: number }>('/dashboard/overview', {
    token: adminToken,
  });
  assert.equal(afterOverview.json.data.totalCustomers, beforeCustomers);

  const alertsRes = await api<{ items: Array<{ id: string }> }>('/alerts', { token: adminToken });
  const firstAlertId = alertsRes.json.data.items[0].id;
  const escRes = await api(`/alerts/${firstAlertId}/escalate`, {
    method: 'PATCH',
    token: adminToken,
    body: { reason: 'Automated E2E escalation validation' },
  });
  assert.equal(escRes.status, 200);
  console.log('✅ 5. Phase 4 Attack Simulator (real pipeline + customer isolation) & Alert Escalation passed');

  // 6. Phase 5: Audit & Governance + Advanced Analytics
  const auditLogs = await api<{ items: unknown[] }>('/audit/logs?limit=10', { token: adminToken });
  assert.equal(auditLogs.status, 200);
  assert.ok(auditLogs.json.data.items.length >= 1);

  const retentionRes = await api<{ policies: Array<{ category: string }> }>('/audit/retention', {
    token: adminToken,
  });
  assert.equal(retentionRes.status, 200);
  assert.equal(retentionRes.json.data.policies.length, 3);

  const analyticsRes = await api<{
    groundTruthMetrics: { recall: null; recallNote: string };
    operationalMetrics: { totalCustomers: number };
  }>('/analytics/overview', { token: adminToken });
  assert.equal(analyticsRes.status, 200);
  assert.equal(analyticsRes.json.data.groundTruthMetrics.recall, null);
  assert.ok(analyticsRes.json.data.operationalMetrics.totalCustomers >= 6);
  console.log('✅ 6. Phase 5 Audit Governance & Honest Ground-Truth Analytics passed\n');
}

main().catch((err) => {
  console.error('❌ Advanced E2E verification failed:', err);
  process.exit(1);
});
