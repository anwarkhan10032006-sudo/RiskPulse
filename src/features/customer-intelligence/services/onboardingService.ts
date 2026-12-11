import {
  onboardingFormSchema,
  profileUpdateSchema,
} from "@/features/customer-intelligence/schemas/onboardingSchema";
import type {
  CustomerOnboardingInput,
  CustomerProfileUpdateInput,
  OnboardingProgressStep,
  OnboardingRecord,
  OnboardingVerificationStatus,
} from "@/features/customer-intelligence/types";
import type { CustomerSummary, RiskIndicator } from "@/types/risk";

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "tempmail.com",
  "10minutemail.com",
  "guerrillamail.com",
  "yopmail.com",
  "trashmail.com",
]);

/**
 * Evaluates explainable onboarding risk indicators without asserting guilt.
 */
export function evaluateOnboardingIndicators(
  input: CustomerOnboardingInput,
  knownDocumentDigests: ReadonlySet<string> = new Set(),
): RiskIndicator[] {
  const indicators: RiskIndicator[] = [];
  const emailDomain = input.email.split("@")[1]?.toLowerCase() ?? "";

  if (DISPOSABLE_EMAIL_DOMAINS.has(emailDomain)) {
    indicators.push({
      id: "onb-disposable-email",
      label: "Disposable Email Domain Indicator",
      category: "identity",
      severity: "high",
      description: `Registration email uses temporary domain "${emailDomain}", which requires secondary verification.`,
      weight: 28,
    });
  }

  if (input.formDurationSeconds > 0 && input.formDurationSeconds < 6) {
    indicators.push({
      id: "onb-rapid-completion",
      label: "Unusually Rapid Onboarding Submission",
      category: "behavioural",
      severity: "medium",
      description: `Onboarding form completed in ${input.formDurationSeconds.toFixed(1)}s, faster than typical manual entry.`,
      weight: 18,
    });
  }

  if (input.monthlyVolumeTier === "over_100k") {
    indicators.push({
      id: "onb-high-volume",
      label: "Enhanced Due Diligence Volume Tier",
      category: "identity",
      severity: "medium",
      description:
        "Declared monthly volume exceeds $100k; manual KYC document verification is recommended before activation.",
      weight: 16,
    });
  }

  if (knownDocumentDigests.has(input.documentDigestSha256.toLowerCase())) {
    indicators.push({
      id: "onb-duplicate-digest",
      label: "Duplicate Document Digest Observed",
      category: "identity",
      severity: "critical",
      description:
        "Submitted document SHA-256 digest matches another onboarding submission in this session.",
      weight: 35,
    });
  }

  return indicators;
}

export function buildOnboardingProgressSteps(params: {
  hasPersonalInfo: boolean;
  hasContactAccount: boolean;
  hasDocumentDigest: boolean;
  verificationStatus: OnboardingVerificationStatus;
}): { steps: OnboardingProgressStep[]; completionPercent: number } {
  const {
    hasPersonalInfo,
    hasContactAccount,
    hasDocumentDigest,
    verificationStatus,
  } = params;

  const isVerified = verificationStatus === "verified";
  const isFlagged = verificationStatus === "flagged";

  const steps: OnboardingProgressStep[] = [
    {
      id: "personal",
      label: "Personal Identity Details",
      completed: hasPersonalInfo,
      status: hasPersonalInfo ? "done" : "current",
    },
    {
      id: "contact-account",
      label: "Contact & Account Setup",
      completed: hasContactAccount,
      status: hasContactAccount ? "done" : hasPersonalInfo ? "current" : "pending",
    },
    {
      id: "document-digest",
      label: "Identity Document & SHA-256 Digest",
      completed: hasDocumentDigest,
      status: hasDocumentDigest ? "done" : hasContactAccount ? "current" : "pending",
    },
    {
      id: "verification-review",
      label: "Security & KYC Verification Status",
      completed: isVerified,
      status: isVerified
        ? "done"
        : isFlagged
          ? "warning"
          : hasDocumentDigest
            ? "current"
            : "pending",
    },
  ];

  const completedCount = steps.filter((s) => s.completed).length;
  const completionPercent = Math.round((completedCount / steps.length) * 100);

  return { steps, completionPercent };
}

export function createInitialOnboardingRecordFromCustomer(
  customer: CustomerSummary,
): OnboardingRecord {
  const verificationStatus: OnboardingVerificationStatus =
    customer.accountStatus === "active"
      ? "verified"
      : customer.accountStatus === "restricted" ||
          customer.accountStatus === "suspended"
        ? "flagged"
        : "under_review";

  const { steps, completionPercent } = buildOnboardingProgressSteps({
    hasPersonalInfo: true,
    hasContactAccount: true,
    hasDocumentDigest: verificationStatus === "verified",
    verificationStatus,
  });

  return {
    customerId: customer.id,
    fullName: customer.name,
    email: customer.email ?? "customer@example.demo",
    phone: "+1-555-0142",
    country: "Not Specified",
    accountType: "checking",
    monthlyVolumeTier: "5k_to_25k",
    accountStatus: customer.accountStatus,
    verificationStatus,
    completionPercent,
    progressSteps: steps,
    suspiciousIndicators: (customer.indicators ?? []).filter(
      (i) => i.category === "identity",
    ),
    updatedAt: customer.lastActivityAt,
    isSynthetic: Boolean(customer.isSynthetic ?? true),
  };
}

export function validateAndBuildOnboardingRecord(
  rawInput: CustomerOnboardingInput,
  knownDocumentDigests: ReadonlySet<string> = new Set(),
): {
  success: true;
  record: OnboardingRecord;
} | {
  success: false;
  fieldErrors: Record<string, string>;
} {
  const parsed = onboardingFormSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return { success: false, fieldErrors };
  }

  const data = parsed.data;
  const indicators = evaluateOnboardingIndicators(data, knownDocumentDigests);
  const hasHighSeverity = indicators.some(
    (ind) => ind.severity === "high" || ind.severity === "critical",
  );

  const verificationStatus: OnboardingVerificationStatus = hasHighSeverity
    ? "flagged"
    : "under_review";

  const { steps, completionPercent } = buildOnboardingProgressSteps({
    hasPersonalInfo: true,
    hasContactAccount: true,
    hasDocumentDigest: true,
    verificationStatus,
  });

  const customerId = `CUST-${Math.floor(2000 + Math.random() * 7999)}`;

  return {
    success: true,
    record: {
      customerId,
      fullName: data.fullName,
      email: data.email,
      phone: data.phone,
      dateOfBirth: data.dateOfBirth,
      country: data.country,
      accountType: data.accountType,
      monthlyVolumeTier: data.monthlyVolumeTier,
      accountStatus: hasHighSeverity ? "under_review" : "active",
      documentType: data.documentType,
      documentFileName: data.documentFileName,
      documentMimeType: data.documentMimeType,
      documentFileSizeBytes: data.documentFileSizeBytes,
      documentDigestSha256: data.documentDigestSha256,
      verificationStatus,
      completionPercent,
      progressSteps: steps,
      suspiciousIndicators: indicators,
      formDurationSeconds: data.formDurationSeconds,
      updatedAt: new Date().toISOString(),
      isSynthetic: true,
    },
  };
}

export function validateProfileUpdate(
  rawUpdate: CustomerProfileUpdateInput,
): {
  success: true;
  data: CustomerProfileUpdateInput;
} | {
  success: false;
  fieldErrors: Record<string, string>;
} {
  const parsed = profileUpdateSchema.safeParse(rawUpdate);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return { success: false, fieldErrors };
  }
  return { success: true, data: parsed.data };
}
