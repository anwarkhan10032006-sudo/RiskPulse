import type {
  AttackReplayTimeline,
  CrossAccountLink,
  FraudNetworkGraph,
  InvestigationCase,
  MuleClusterIndicator,
  VerificationRecommendation,
} from "../types";

/**
 * SYNTHETIC DEMO DATA — Used only when Person 2's backend is unconfigured
 * and NEXT_PUBLIC_ENABLE_DEMO_DATA=true. Never treat as live production data.
 */
export const SYNTHETIC_INVESTIGATION_CASES: InvestigationCase[] = [
  {
    id: "INV-041",
    caseId: "CASE-2026-041",
    title: "Cross-geo wire transfer from unverified device",
    customerId: "CUST-1024",
    customerName: "Aarav Mehta",
    assignee: "Lead Investigator",
    status: "open",
    severity: "critical",
    summary:
      "Held wire TXN-90421 ($48,500) triggered by unseen device fingerprint DEV-UNKN-882 and 6.4x amount deviation.",
    linkedAccountIds: ["ACC-4401", "ACC-3190"],
    linkedTransactionIds: ["TXN-90421"],
    indicators: [
      {
        id: "IND-CASE-01",
        label: "Shared Unseen Device Fingerprint",
        category: "device",
        severity: "critical",
        description: "Device DEV-UNKN-882 appeared on 2 unrelated accounts within 30 minutes.",
        weight: 0.45,
      },
    ],
    notes: [
      {
        id: "NOTE-01",
        author: "System Triage",
        content: "Case created automatically from held transaction TXN-90421.",
        createdAt: "2026-12-11T14:15:05Z",
      },
    ],
    auditTrail: [
      {
        id: "AUD-01",
        action: "CASE_CREATED",
        actor: "RiskPulse Engine",
        timestamp: "2026-12-11T14:15:05Z",
        details: "Linked TXN-90421 (status: held).",
      },
    ],
    customerIntelligence: {
      customerId: "CUST-1024",
      onboardingStatus: "verified",
      faceVerificationStatus: "passed",
      livenessCheckStatus: "step_up_recommended",
      deviceTrustLevel: "untrusted",
      digitalSignatureVerified: false,
      behaviouralRiskSignals: ["Unusual session navigation cadence"],
    },
    createdAt: "2026-12-11T14:15:05Z",
    updatedAt: "2026-12-11T14:16:00Z",
    isSynthetic: true,
  },
  {
    id: "INV-039",
    caseId: "CASE-2026-039",
    title: "Rapid inbound-to-outbound pass-through velocity",
    customerId: "CUST-1088",
    customerName: "Priya Nair",
    assignee: "Senior Analyst",
    status: "in_progress",
    severity: "high",
    summary:
      "Pending UPI transfer TXN-90420 ($3,200) initiated 4 minutes after inbound credit; linked to shared device DEV-UNKN-882.",
    linkedAccountIds: ["ACC-3190", "ACC-7712"],
    linkedTransactionIds: ["TXN-90420"],
    indicators: [
      {
        id: "IND-CASE-02",
        label: "Rapid Pass-Through Velocity",
        category: "network",
        severity: "high",
        description: "94% of inbound funds moved outbound within 10 minutes.",
        weight: 0.38,
      },
      {
        id: "IND-CASE-03",
        label: "Cross-Account Device Overlap",
        category: "device",
        severity: "high",
        description: "Device fingerprint overlaps with ACC-4401.",
        weight: 0.32,
      },
    ],
    notes: [
      {
        id: "NOTE-02",
        author: "Senior Analyst (Demo)",
        content: "Reviewing linked beneficiary account ACC-7712 before recommending step-up check.",
        createdAt: "2026-12-11T13:58:00Z",
      },
    ],
    auditTrail: [
      {
        id: "AUD-02",
        action: "CASE_CREATED (Demo)",
        actor: "RiskPulse Engine (Demo)",
        timestamp: "2026-12-11T13:53:00Z",
        details: "Synthetic demo audit entry: triggered by TXN-90420.",
      },
      {
        id: "AUD-03",
        action: "STATUS_IN_PROGRESS (Demo)",
        actor: "Senior Analyst (Demo)",
        timestamp: "2026-12-11T13:57:00Z",
        details: "Synthetic demo audit entry: assigned for velocity review.",
      },
    ],
    customerIntelligence: {
      customerId: "CUST-1088",
      onboardingStatus: "verified",
      faceVerificationStatus: "passed",
      livenessCheckStatus: "passed",
      deviceTrustLevel: "medium",
      digitalSignatureVerified: true,
      behaviouralRiskSignals: ["Elevated transfer cadence vs. 30-day baseline"],
    },
    createdAt: "2026-12-11T13:53:00Z",
    updatedAt: "2026-12-11T13:58:00Z",
    isSynthetic: true,
  },
  {
    id: "INV-035",
    caseId: "CASE-2026-035",
    title: "Incomplete 3DS card challenge on digital goods",
    customerId: "CUST-1102",
    customerName: "Rohan Kapoor",
    assignee: "Lead Investigator",
    status: "closed_cleared",
    severity: "medium",
    summary:
      "Failed card attempt TXN-90419 ($940) due to 3DS challenge timeout; customer confirmed legitimate retry.",
    linkedAccountIds: ["ACC-2214"],
    linkedTransactionIds: ["TXN-90419"],
    indicators: [
      {
        id: "IND-CASE-04",
        label: "3DS Challenge Timeout",
        category: "identity",
        severity: "medium",
        description: "Issuer step-up challenge expired before completion.",
        weight: 0.25,
      },
    ],
    notes: [
      {
        id: "NOTE-03",
        author: "Lead Investigator (Demo)",
        content: "Cleared after verified customer confirmation; no funds settled on failed attempt.",
        createdAt: "2026-12-11T13:30:00Z",
      },
    ],
    auditTrail: [
      {
        id: "AUD-04",
        action: "CASE_CLOSED_CLEARED (Demo)",
        actor: "Lead Investigator (Demo)",
        timestamp: "2026-12-11T13:30:00Z",
        details: "Synthetic demo audit entry: closed as cleared.",
      },
    ],
    createdAt: "2026-12-11T13:20:00Z",
    updatedAt: "2026-12-11T13:30:00Z",
    isSynthetic: true,
  },
];

export const SYNTHETIC_CROSS_ACCOUNT_LINKS: CrossAccountLink[] = [
  {
    id: "LINK-01",
    sourceAccountId: "ACC-4401",
    targetAccountId: "ACC-3190",
    targetCustomerName: "Priya Nair",
    sharedAttributeType: "device",
    attributeValueMasked: "DEV-UNKN-***882",
    confidence: 0.91,
    riskLevel: "high",
    detectedAt: "2026-12-11T14:10:00Z",
    isSynthetic: true,
  },
  {
    id: "LINK-02",
    sourceAccountId: "ACC-4401",
    targetAccountId: "ACC-7712",
    targetCustomerName: "Vikram Sethi",
    sharedAttributeType: "beneficiary",
    attributeValueMasked: "IBAN-****-9941",
    confidence: 0.84,
    riskLevel: "medium",
    detectedAt: "2026-12-11T13:45:00Z",
    isSynthetic: true,
  },
];

export const SYNTHETIC_FRAUD_NETWORK: FraudNetworkGraph = {
  nodes: [
    { id: "ACC-4401", label: "ACC-4401 (A. Mehta)", entityType: "account", riskLevel: "critical", riskScore: 89 },
    { id: "ACC-3190", label: "ACC-3190 (P. Nair)", entityType: "account", riskLevel: "high", riskScore: 68 },
    { id: "DEV-UNKN-882", label: "DEV-UNKN-882", entityType: "device", riskLevel: "critical", riskScore: 92 },
    { id: "BEN-9941", label: "Offshore Logistics", entityType: "beneficiary", riskLevel: "high", riskScore: 76 },
  ],
  edges: [
    { id: "E-1", source: "ACC-4401", target: "DEV-UNKN-882", relationship: "login_from", weight: 0.9, flagged: true },
    { id: "E-2", source: "ACC-3190", target: "DEV-UNKN-882", relationship: "login_from", weight: 0.88, flagged: true },
    { id: "E-3", source: "ACC-4401", target: "BEN-9941", relationship: "wire_attempt", weight: 0.95, flagged: true },
  ],
  isSynthetic: true,
};

export const SYNTHETIC_MULE_CLUSTERS: MuleClusterIndicator[] = [
  {
    clusterId: "MULE-CL-07",
    label: "Rapid Pass-Through Ring #07",
    accountIds: ["ACC-3190", "ACC-7712", "ACC-8803"],
    fanInCount: 11,
    fanOutCount: 9,
    passThroughRatio: 0.94,
    avgHoldMinutes: 6,
    riskScore: 82,
    riskLevel: "high",
    indicators: [
      {
        id: "IND-MULE-01",
        label: "94% Same-Hour Pass-Through",
        category: "network",
        severity: "high",
        description: "94% of inbound funds exited within 10 minutes across 3 linked accounts.",
        weight: 0.5,
      },
    ],
    isSynthetic: true,
  },
];

export const SYNTHETIC_ATTACK_REPLAY: AttackReplayTimeline = {
  incidentId: "CASE-2026-041",
  title: "Account Takeover & Wire Attempt Sequence (Demo)",
  events: [
    {
      id: "REP-01",
      incidentId: "CASE-2026-041",
      stepOrder: 1,
      timestamp: "2026-12-11T14:02:00Z",
      eventType: "NEW_DEVICE_LOGIN",
      actorId: "DEV-UNKN-882",
      description: "Session initiated from unrecognized device in Singapore.",
      riskDelta: 35,
      cumulativeRiskScore: 35,
      metadata: { geo: "Singapore", deviceTrust: "untrusted" },
    },
    {
      id: "REP-02",
      incidentId: "CASE-2026-041",
      stepOrder: 2,
      timestamp: "2026-12-11T14:09:00Z",
      eventType: "BENEFICIARY_ADDED",
      actorId: "ACC-4401",
      description: "New external beneficiary Offshore Logistics Ltd added.",
      riskDelta: 24,
      cumulativeRiskScore: 59,
      metadata: { beneficiary: "Offshore Logistics Ltd" },
    },
    {
      id: "REP-03",
      incidentId: "CASE-2026-041",
      stepOrder: 3,
      timestamp: "2026-12-11T14:15:00Z",
      eventType: "TRANSACTION_HELD",
      actorId: "TXN-90421",
      description: "Wire of $48,500 placed on hold for investigator review.",
      riskDelta: 30,
      cumulativeRiskScore: 89,
      metadata: { amount: 48500, status: "held" },
    },
  ],
  isSynthetic: true,
};

export const SYNTHETIC_VERIFICATION_RECOMMENDATIONS: VerificationRecommendation[] = [
  {
    id: "REC-301",
    targetAccountId: "ACC-4401",
    customerId: "CUST-1024",
    transactionId: "TXN-90421",
    recommendedAction: "step_up_liveness",
    rationale:
      "Unrecognized device + 6.4x wire amount deviation; recommend step-up liveness verification before releasing hold.",
    priority: "critical",
    indicators: [
      {
        id: "IND-REC-01",
        label: "Digital Signature Unverified",
        category: "identity",
        severity: "high",
        description: "Session lacks valid hardware-backed signature.",
        weight: 0.35,
      },
    ],
    status: "pending",
    createdAt: "2026-12-11T14:15:10Z",
    isSynthetic: true,
  },
  {
    id: "REC-302",
    targetAccountId: "ACC-3190",
    customerId: "CUST-1088",
    transactionId: "TXN-90420",
    recommendedAction: "manual_review",
    rationale:
      "Rapid pass-through velocity combined with cross-account device overlap; recommend manual review of beneficiary relationship.",
    priority: "high",
    indicators: [
      {
        id: "IND-REC-02",
        label: "Rapid Pass-Through Velocity",
        category: "network",
        severity: "high",
        description: "Outbound transfer occurred 4 minutes after inbound credit.",
        weight: 0.38,
      },
      {
        id: "IND-REC-03",
        label: "Cross-Account Device Overlap",
        category: "device",
        severity: "high",
        description: "Device fingerprint overlaps with ACC-4401.",
        weight: 0.32,
      },
    ],
    status: "pending",
    createdAt: "2026-12-11T13:55:00Z",
    isSynthetic: true,
  },
  {
    id: "REC-303",
    targetAccountId: "ACC-2214",
    customerId: "CUST-1102",
    transactionId: "TXN-90419",
    recommendedAction: "document_recheck",
    rationale:
      "3DS challenge timed out during digital goods purchase; optional document re-verification suggested if retries continue.",
    priority: "medium",
    indicators: [
      {
        id: "IND-REC-04",
        label: "3DS Challenge Timeout",
        category: "identity",
        severity: "medium",
        description: "Issuer step-up challenge expired before completion.",
        weight: 0.25,
      },
    ],
    status: "dismissed",
    createdAt: "2026-12-11T13:22:00Z",
    isSynthetic: true,
  },
];
