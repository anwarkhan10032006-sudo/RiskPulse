export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'RiskPulse Fraudulent Behaviour Detection API',
    version: '1.0.0',
    description: `
**RiskPulse** is an explainable, real-time fraudulent behaviour detection platform backend.

### Authentication & RBAC
- Protected REST endpoints require \`Authorization: Bearer <JWT>\`.
- Supported roles: \`ADMIN\`, \`INVESTIGATOR\`, \`ANALYST\`.

### Real-Time Socket.IO Events
Connect via \`socket.io-client\` to the root server URL with JWT authentication:
\`\`\`ts
const socket = io(API_ORIGIN, { auth: { token: jwtToken } });
\`\`\`
- \`socket:connected\`: Emitted to client upon successful JWT handshake; confirms joined rooms (\`alerts\`, \`role:<ROLE>\`).
- \`alert:created\`: Broadcast to \`alerts\` room whenever a transaction scores \`>= 60\` and generates an \`OPEN\` \`FraudAlert\`.
- \`alert:updated\`: Broadcast to \`alerts\` room whenever an alert is acknowledged or resolved.

### Responsible AI & Privacy Principles
- Risk scores (\`0–100\`) are probabilistic **risk indicators**, never standalone proof of fraud.
- Behavioural ingestion strictly rejects \`password\`, \`keystroke\`, \`typedText\`, \`pin\`, and \`cvv\` keys.
- Device registration strictly accepts PEM **public keys** only (never private keys).
    `.trim(),
  },
  servers: [
    {
      url: '/api',
      description: 'Current server /api base path',
    },
  ],
  tags: [
    { name: 'System', description: 'Health check and OpenAPI documentation' },
    { name: 'Auth', description: 'JWT registration, login, and profile' },
    { name: 'Customers', description: 'Customer profiles, activity timelines, and beneficiaries' },
    { name: 'Devices', description: 'Device fingerprinting and ECDSA/RSA public-key verification' },
    { name: 'Behaviour', description: 'Privacy-safe behavioural telemetry and baseline deviation analysis' },
    { name: 'Transactions', description: 'Transaction ingestion and explainable risk evaluation' },
    { name: 'Alerts', description: 'Real-time fraud alert lifecycle management' },
    { name: 'Network', description: 'Cross-account shared attribute relationship graph' },
    { name: 'Cases', description: 'Investigation case workflow, notes, and investigator feedback' },
    { name: 'Dashboard', description: 'Operational metrics, risk distribution, and trends' },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ApiErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Validation failed' },
          errors: { type: 'object', nullable: true },
        },
      },
      Role: {
        type: 'string',
        enum: ['ADMIN', 'INVESTIGATOR', 'ANALYST'],
      },
      RiskLevel: {
        type: 'string',
        enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      },
      KycStatus: {
        type: 'string',
        enum: ['PENDING', 'VERIFIED', 'REJECTED', 'FLAGGED'],
      },
      TransactionStatus: {
        type: 'string',
        enum: ['PENDING', 'COMPLETED', 'FLAGGED', 'BLOCKED', 'FAILED'],
      },
      AlertStatus: {
        type: 'string',
        enum: ['OPEN', 'ACKNOWLEDGED', 'INVESTIGATING', 'RESOLVED', 'FALSE_POSITIVE'],
      },
      CaseStatus: {
        type: 'string',
        enum: [
          'OPEN',
          'IN_PROGRESS',
          'ESCALATED',
          'CLOSED_CONFIRMED_FRAUD',
          'CLOSED_FALSE_POSITIVE',
        ],
      },
    },
  },
  security: [{ BearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Server uptime and PostgreSQL connectivity check',
        security: [],
        responses: {
          '200': { description: 'Healthy API and database connection' },
          '503': { description: 'Database disconnected' },
        },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a staff user account',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Demo Analyst' },
                  email: { type: 'string', example: 'analyst@riskpulse.io' },
                  password: { type: 'string', example: 'Password123!' },
                  role: { $ref: '#/components/schemas/Role' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'User registered and JWT issued' },
          '409': { description: 'Email already exists' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate and receive Bearer JWT',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'admin@riskpulse.io' },
                  password: { type: 'string', example: 'Password123!' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'JWT token + safe user profile' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get currently authenticated user profile',
        responses: {
          '200': { description: 'Current user profile' },
          '401': { description: 'Missing or invalid token' },
        },
      },
    },
    '/customers': {
      post: {
        tags: ['Customers'],
        summary: 'Create a customer with initial CustomerProfile',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['externalId', 'fullName', 'email', 'phone'],
                properties: {
                  externalId: { type: 'string', example: 'CUST-2001' },
                  fullName: { type: 'string', example: 'Aarav Mehta' },
                  email: { type: 'string', example: 'aarav@example.com' },
                  phone: { type: 'string', example: '+919876543210' },
                  kycStatus: { $ref: '#/components/schemas/KycStatus' },
                  profile: {
                    type: 'object',
                    properties: {
                      address: { type: 'string' },
                      city: { type: 'string', example: 'Bengaluru' },
                      country: { type: 'string', example: 'India' },
                      occupation: { type: 'string', example: 'Engineer' },
                      expectedMonthlyVolume: { type: 'number', example: 50000 },
                      averageTransactionAmount: { type: 'number', example: 5000 },
                      preferredCurrency: { type: 'string', example: 'INR' },
                    },
                  },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Customer created' } },
      },
      get: {
        tags: ['Customers'],
        summary: 'Paginated & filterable customer list',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'riskLevel', in: 'query', schema: { $ref: '#/components/schemas/RiskLevel' } },
          { name: 'kycStatus', in: 'query', schema: { $ref: '#/components/schemas/KycStatus' } },
          { name: 'isFlagged', in: 'query', schema: { type: 'boolean' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Paginated customers' } },
      },
    },
    '/customers/{id}': {
      get: {
        tags: ['Customers'],
        summary: 'Get customer details with profile, devices, beneficiaries, and latest assessments',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Customer detail' }, '404': { description: 'Not found' } },
      },
      patch: {
        tags: ['Customers'],
        summary: 'Update customer or profile fields (ADMIN, INVESTIGATOR)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object' } } },
        },
        responses: { '200': { description: 'Updated customer' } },
      },
    },
    '/customers/{id}/activity': {
      get: {
        tags: ['Customers'],
        summary: 'Unified chronological timeline of transactions, sessions, behaviour events, and alerts',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Customer activity timeline' } },
      },
    },
    '/customers/{id}/risk': {
      get: {
        tags: ['Customers'],
        summary: 'Current risk score and full RiskAssessment history',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Customer risk history' } },
      },
    },
    '/customers/{id}/transactions': {
      get: {
        tags: ['Customers'],
        summary: 'Paginated transaction history for a specific customer',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Customer transactions' } },
      },
    },
    '/customers/{id}/beneficiaries': {
      post: {
        tags: ['Customers'],
        summary: 'Add a beneficiary to customer account (updates lastProfileChangeAt)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'accountNumber', 'bankCode'],
                properties: {
                  name: { type: 'string' },
                  accountNumber: { type: 'string' },
                  bankCode: { type: 'string' },
                  relationship: { type: 'string' },
                  isVerified: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Beneficiary added' } },
      },
    },
    '/devices/register': {
      post: {
        tags: ['Devices'],
        summary: 'Register device fingerprint and optional PEM public key (never private keys)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customerId', 'fingerprintHash'],
                properties: {
                  customerId: { type: 'string' },
                  fingerprintHash: { type: 'string' },
                  deviceName: { type: 'string' },
                  os: { type: 'string' },
                  browser: { type: 'string' },
                  isTrusted: { type: 'boolean' },
                  publicKey: { type: 'string', description: 'PEM-encoded public key only' },
                  algorithm: { type: 'string', default: 'ECDSA-P256' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Device registered' } },
      },
    },
    '/devices/verify': {
      post: {
        tags: ['Devices'],
        summary: 'Verify a signed challenge against active DeviceSignature public key',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['deviceId', 'challenge', 'signatureBase64'],
                properties: {
                  deviceId: { type: 'string' },
                  challenge: { type: 'string' },
                  signatureBase64: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Verification result' } },
      },
    },
    '/devices/{customerId}': {
      get: {
        tags: ['Devices'],
        summary: 'List registered devices and active public keys for a customer',
        parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Customer devices' } },
      },
    },
    '/devices/{deviceId}/activity': {
      get: {
        tags: ['Devices'],
        summary: 'Recent transactions, sessions, and customers observed on a device',
        parameters: [{ name: 'deviceId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Device activity' } },
      },
    },
    '/behaviour/events': {
      post: {
        tags: ['Behaviour'],
        summary: 'Ingest single or batch privacy-safe behavioural events',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customerId', 'eventType', 'actionCategory'],
                properties: {
                  customerId: { type: 'string' },
                  sessionId: { type: 'string' },
                  deviceId: { type: 'string' },
                  eventType: { type: 'string', example: 'PAYMENT_CONFIRM' },
                  actionCategory: { type: 'string', example: 'PAYMENT_FLOW' },
                  durationMs: { type: 'integer', example: 1400 },
                  metadata: { type: 'object' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Events ingested' },
          '400': { description: 'Rejected due to forbidden sensitive keys (password/keystroke/pin/cvv)' },
        },
      },
    },
    '/behaviour/{customerId}': {
      get: {
        tags: ['Behaviour'],
        summary: 'List recent behavioural events for a customer',
        parameters: [
          { name: 'customerId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
        ],
        responses: { '200': { description: 'Behavioural events' } },
      },
    },
    '/behaviour/{customerId}/analysis': {
      get: {
        tags: ['Behaviour'],
        summary: 'Compare latest behavioural window against customer statistical baseline',
        parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Behavioural baseline & deviation indicators' } },
      },
    },
    '/transactions': {
      post: {
        tags: ['Transactions'],
        summary: 'Ingest transaction, evaluate explainable risk score, and auto-trigger alerts if score >= 60',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customerId', 'amount', 'channel'],
                properties: {
                  customerId: { type: 'string' },
                  beneficiaryId: { type: 'string' },
                  deviceId: { type: 'string' },
                  amount: { type: 'number', example: 4500 },
                  currency: { type: 'string', default: 'INR' },
                  channel: { type: 'string', example: 'UPI' },
                  ipAddress: { type: 'string', example: '49.37.201.14' },
                  location: { type: 'string', example: 'Bengaluru' },
                  country: { type: 'string', example: 'India' },
                  latitude: { type: 'number', example: 12.9716 },
                  longitude: { type: 'number', example: 77.5946 },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Transaction evaluated with RiskAssessment and optional FraudAlert' } },
      },
      get: {
        tags: ['Transactions'],
        summary: 'Paginated & filterable transaction list',
        parameters: [
          { name: 'status', in: 'query', schema: { $ref: '#/components/schemas/TransactionStatus' } },
          { name: 'riskLevel', in: 'query', schema: { $ref: '#/components/schemas/RiskLevel' } },
          { name: 'customerId', in: 'query', schema: { type: 'string' } },
          { name: 'minAmount', in: 'query', schema: { type: 'number' } },
          { name: 'maxAmount', in: 'query', schema: { type: 'number' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Paginated transactions' } },
      },
    },
    '/transactions/{id}': {
      get: {
        tags: ['Transactions'],
        summary: 'Detailed transaction view with customer, device, risk assessment, and alerts',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Transaction details' } },
      },
    },
    '/alerts': {
      get: {
        tags: ['Alerts'],
        summary: 'Paginated & filterable fraud alerts',
        parameters: [
          { name: 'status', in: 'query', schema: { $ref: '#/components/schemas/AlertStatus' } },
          { name: 'riskLevel', in: 'query', schema: { $ref: '#/components/schemas/RiskLevel' } },
          { name: 'customerId', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Paginated alerts' } },
      },
    },
    '/alerts/history': {
      get: {
        tags: ['Alerts'],
        summary: 'Resolved and false-positive alert history',
        responses: { '200': { description: 'Alert history' } },
      },
    },
    '/alerts/{id}': {
      get: {
        tags: ['Alerts'],
        summary: 'Full alert details',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Alert details' } },
      },
    },
    '/alerts/{id}/acknowledge': {
      patch: {
        tags: ['Alerts'],
        summary: 'Acknowledge an alert and broadcast alert:updated over Socket.IO',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Alert acknowledged' } },
      },
    },
    '/alerts/{id}/resolve': {
      patch: {
        tags: ['Alerts'],
        summary: 'Resolve or mark alert as FALSE_POSITIVE (ADMIN, INVESTIGATOR)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['RESOLVED', 'FALSE_POSITIVE'] },
                  resolutionNote: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Alert resolved' } },
      },
    },
    '/network/{customerId}': {
      get: {
        tags: ['Network'],
        summary: 'Cross-account relationship graph (stored + dynamic shared device/IP/beneficiary links)',
        parameters: [{ name: 'customerId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Nodes, edges, and non-proof-of-fraud disclaimer' } },
      },
    },
    '/cases': {
      get: {
        tags: ['Cases'],
        summary: 'Paginated investigation cases',
        parameters: [
          { name: 'status', in: 'query', schema: { $ref: '#/components/schemas/CaseStatus' } },
          { name: 'priority', in: 'query', schema: { $ref: '#/components/schemas/RiskLevel' } },
          { name: 'assignedToId', in: 'query', schema: { type: 'string' } },
          { name: 'customerId', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Paginated cases' } },
      },
      post: {
        tags: ['Cases'],
        summary: 'Create an InvestigationCase with auto-generated CASE-YYYY-XXXX number',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customerId', 'title', 'summary'],
                properties: {
                  customerId: { type: 'string' },
                  title: { type: 'string' },
                  summary: { type: 'string' },
                  priority: { $ref: '#/components/schemas/RiskLevel' },
                  assignedToId: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Case created' } },
      },
    },
    '/cases/{id}': {
      get: {
        tags: ['Cases'],
        summary: 'Full case details with notes, feedback, and recent customer alerts',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Case details' } },
      },
      patch: {
        tags: ['Cases'],
        summary: 'Update case status, priority, assignee, or summary (ADMIN, INVESTIGATOR)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object' } } },
        },
        responses: { '200': { description: 'Case updated' } },
      },
    },
    '/cases/{id}/notes': {
      post: {
        tags: ['Cases'],
        summary: 'Append an investigation note',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['content'],
                properties: { content: { type: 'string' } },
              },
            },
          },
        },
        responses: { '201': { description: 'Note added' } },
      },
    },
    '/cases/{id}/feedback': {
      post: {
        tags: ['Cases'],
        summary: 'Record true/false-positive investigator feedback (ADMIN, INVESTIGATOR)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['isTruePositive', 'reason'],
                properties: {
                  isTruePositive: { type: 'boolean' },
                  reason: { type: 'string' },
                  alertId: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Feedback recorded' } },
      },
    },
    '/dashboard/overview': {
      get: {
        tags: ['Dashboard'],
        summary: 'Real-time PostgreSQL KPI counts and average risk score',
        responses: { '200': { description: 'Overview metrics' } },
      },
    },
    '/dashboard/risk-distribution': {
      get: {
        tags: ['Dashboard'],
        summary: 'Customer and RiskAssessment distribution by RiskLevel',
        responses: { '200': { description: 'Risk distribution' } },
      },
    },
    '/dashboard/transaction-trends': {
      get: {
        tags: ['Dashboard'],
        summary: 'Daily/hourly transaction volume and flagged/blocked trends',
        parameters: [
          { name: 'days', in: 'query', schema: { type: 'integer', default: 7 } },
        ],
        responses: { '200': { description: 'Transaction time series' } },
      },
    },
    '/dashboard/recent-alerts': {
      get: {
        tags: ['Dashboard'],
        summary: 'Latest 10 FraudAlert records',
        responses: { '200': { description: 'Recent alerts' } },
      },
    },
    '/dashboard/activity': {
      get: {
        tags: ['Dashboard'],
        summary: 'Latest 20 AuditLog operational feed entries',
        responses: { '200': { description: 'Recent audit activity' } },
      },
    },
  },
};

export function renderSwaggerHtml(specUrl = '/api/docs.json'): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>RiskPulse API Documentation</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; background: #fafafa; }
    .topbar { display: none; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: '${specUrl}',
        dom_id: '#swagger-ui',
        deepLinking: true,
        persistAuthorization: true
      });
    };
  </script>
</body>
</html>`;
}
