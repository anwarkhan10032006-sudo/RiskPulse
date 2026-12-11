"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Save,
  Upload,
  UserPlus,
} from "lucide-react";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  MAX_DOCUMENT_SIZE_BYTES,
} from "@/features/customer-intelligence/schemas/onboardingSchema";
import {
  buildOnboardingProgressSteps,
  validateAndBuildOnboardingRecord,
  validateProfileUpdate,
} from "@/features/customer-intelligence/services/onboardingService";
import type {
  CustomerAccountType,
  CustomerOnboardingInput,
  CustomerProfileUpdateInput,
  IdentityDocumentType,
  MonthlyVolumeTier,
  OnboardingRecord,
  OnboardingVerificationStatus,
} from "@/features/customer-intelligence/types";
import { computeFileSha256Hex } from "@/features/customer-intelligence/utils/sha256";
import type { AccountStatus } from "@/types/risk";

interface CustomerOnboardingPanelProps {
  activeRecord: OnboardingRecord | null;
  knownDocumentDigests: ReadonlySet<string>;
  onOnboardingCreated: (record: OnboardingRecord, durationSeconds: number) => Promise<void>;
  onProfileUpdated: (
    customerId: string,
    updated: OnboardingRecord,
  ) => Promise<void>;
  onFormStarted?: () => void;
}

const VERIFICATION_STATUS_META: Record<
  OnboardingVerificationStatus,
  { label: string; variant: "neutral" | "info" | "warning" | "success" | "critical" }
> = {
  not_started: { label: "Not Started", variant: "neutral" },
  pending_documents: { label: "Pending Documents", variant: "info" },
  under_review: { label: "Under Review", variant: "warning" },
  verified: { label: "Verified", variant: "success" },
  flagged: { label: "Flagged for Review", variant: "critical" },
};

export function CustomerOnboardingPanel({
  activeRecord,
  knownDocumentDigests,
  onOnboardingCreated,
  onProfileUpdated,
  onFormStarted,
}: CustomerOnboardingPanelProps) {
  // New customer onboarding form state
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [dateOfBirth, setDateOfBirth] = React.useState("1994-05-18");
  const [country, setCountry] = React.useState("India");
  const [accountType, setAccountType] =
    React.useState<CustomerAccountType>("checking");
  const [monthlyVolumeTier, setMonthlyVolumeTier] =
    React.useState<MonthlyVolumeTier>("5k_to_25k");
  const [documentType, setDocumentType] =
    React.useState<IdentityDocumentType>("passport");
  const [docMeta, setDocMeta] = React.useState<{
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    sha256: string;
  } | null>(null);
  const [docError, setDocError] = React.useState<string | null>(null);
  const [hashingDoc, setHashingDoc] = React.useState(false);

  const formStartedAtRef = React.useRef<number | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [submitMessage, setSubmitMessage] = React.useState<string | null>(null);

  // Existing customer management state
  const [editName, setEditName] = React.useState(activeRecord?.fullName ?? "");
  const [editEmail, setEditEmail] = React.useState(activeRecord?.email ?? "");
  const [editPhone, setEditPhone] = React.useState(activeRecord?.phone ?? "");
  const [editAccountStatus, setEditAccountStatus] = React.useState<AccountStatus>(
    activeRecord?.accountStatus ?? "under_review",
  );
  const [editVerificationStatus, setEditVerificationStatus] =
    React.useState<OnboardingVerificationStatus>(
      activeRecord?.verificationStatus ?? "under_review",
    );
  const [editErrors, setEditErrors] = React.useState<Record<string, string>>({});
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [profileSaveMsg, setProfileSaveMsg] = React.useState<string | null>(null);

  const markFormTouched = () => {
    if (formStartedAtRef.current === null) {
      formStartedAtRef.current = Date.now();
      onFormStarted?.();
    }
  };

  const handleDocumentChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    markFormTouched();
    setDocError(null);
    const file = event.target.files?.[0];
    if (!file) {
      setDocMeta(null);
      return;
    }

    if (!(ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
      setDocMeta(null);
      setDocError("Unsupported file type. Upload JPEG, PNG, or PDF only.");
      return;
    }

    if (file.size <= 0 || file.size > MAX_DOCUMENT_SIZE_BYTES) {
      setDocMeta(null);
      setDocError("File size must be between 1 byte and 5 MB.");
      return;
    }

    setHashingDoc(true);
    try {
      const digest = await computeFileSha256Hex(file);
      setDocMeta({
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        sha256: digest,
      });
    } catch (err) {
      setDocError(
        err instanceof Error
          ? err.message
          : "Unable to compute SHA-256 document digest.",
      );
    } finally {
      setHashingDoc(false);
    }
  };

  const handleCreateCustomer = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setSubmitMessage(null);

    const startedAt = formStartedAtRef.current ?? Date.now();
    const durationSeconds = Math.max(
      0.5,
      Number(((Date.now() - startedAt) / 1000).toFixed(1)),
    );

    const payload: CustomerOnboardingInput = {
      fullName,
      email,
      phone,
      dateOfBirth,
      country,
      accountType,
      monthlyVolumeTier,
      documentType,
      documentFileName: docMeta?.fileName ?? "",
      documentMimeType: docMeta?.mimeType ?? "",
      documentFileSizeBytes: docMeta?.fileSizeBytes ?? 0,
      documentDigestSha256: docMeta?.sha256 ?? "",
      formDurationSeconds: durationSeconds,
    };

    const result = validateAndBuildOnboardingRecord(payload, knownDocumentDigests);
    if (!result.success) {
      setFieldErrors(result.fieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await onOnboardingCreated(result.record, durationSeconds);
      setSubmitMessage(
        `Customer ${result.record.fullName} (${result.record.customerId}) registered in local/synthetic adapter.`,
      );
      formStartedAtRef.current = null;
      setFullName("");
      setEmail("");
      setPhone("");
      setDocMeta(null);
    } catch (err) {
      setFieldErrors({
        form:
          err instanceof Error
            ? err.message
            : "Unable to complete onboarding submission.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeRecord) return;
    setProfileSaveMsg(null);

    const updateInput: CustomerProfileUpdateInput = {
      fullName: editName,
      email: editEmail,
      phone: editPhone,
      accountStatus: editAccountStatus,
      verificationStatus: editVerificationStatus,
    };

    const validated = validateProfileUpdate(updateInput);
    if (!validated.success) {
      setEditErrors(validated.fieldErrors);
      return;
    }

    setEditErrors({});
    setSavingProfile(true);
    try {
      const { steps, completionPercent } = buildOnboardingProgressSteps({
        hasPersonalInfo: true,
        hasContactAccount: true,
        hasDocumentDigest: Boolean(activeRecord.documentDigestSha256) ||
          validated.data.verificationStatus === "verified",
        verificationStatus: validated.data.verificationStatus,
      });

      const updated: OnboardingRecord = {
        ...activeRecord,
        fullName: validated.data.fullName,
        email: validated.data.email,
        phone: validated.data.phone,
        accountStatus: validated.data.accountStatus,
        verificationStatus: validated.data.verificationStatus,
        progressSteps: steps,
        completionPercent,
        updatedAt: new Date().toISOString(),
        isSynthetic: true,
      };

      await onProfileUpdated(activeRecord.customerId, updated);
      setProfileSaveMsg(
        "Customer record updated and structural modification event recorded.",
      );
    } catch (err) {
      setEditErrors({
        form:
          err instanceof Error
            ? err.message
            : "Unable to update customer record on backend.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const statusMeta = activeRecord
    ? VERIFICATION_STATUS_META[activeRecord.verificationStatus]
    : null;

  return (
    <div className="space-y-6">
      {/* Verification Progress & Suspicious Onboarding Indicators */}
      {activeRecord ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">
                  Onboarding &amp; Verification Progress
                </CardTitle>
                <CardDescription>
                  Subject: {activeRecord.fullName} ({activeRecord.customerId})
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {statusMeta ? (
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                ) : null}
                <StatusBadge status={activeRecord.accountStatus} />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-rp-text-secondary">Completion</span>
                  <span className="font-semibold text-rp-text">
                    {activeRecord.completionPercent}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-rp-sidebar">
                  <div
                    className="h-full rounded-full bg-rp-primary transition-all"
                    style={{ width: `${activeRecord.completionPercent}%` }}
                  />
                </div>
              </div>

              <ul className="space-y-2">
                {activeRecord.progressSteps.map((step) => (
                  <li
                    key={step.id}
                    className="flex items-center justify-between rounded-lg border border-rp-border bg-rp-sidebar/60 px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 text-rp-text">
                      {step.completed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-rp-success" />
                      ) : step.status === "warning" ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-rp-critical" />
                      ) : (
                        <span className="h-2.5 w-2.5 rounded-full bg-rp-primary" />
                      )}
                      <span>{step.label}</span>
                    </span>
                    <Badge
                      variant={
                        step.completed
                          ? "success"
                          : step.status === "warning"
                            ? "critical"
                            : "neutral"
                      }
                    >
                      {step.status}
                    </Badge>
                  </li>
                ))}
              </ul>

              {activeRecord.documentDigestSha256 ? (
                <div className="rounded-lg border border-rp-border bg-rp-sidebar p-3 text-xs">
                  <p className="font-medium text-rp-text">
                    Identity Document Digest ({activeRecord.documentType})
                  </p>
                  <p className="mt-1 text-rp-text-secondary">
                    {activeRecord.documentFileName} ·{" "}
                    {Math.round((activeRecord.documentFileSizeBytes ?? 0) / 1024)} KB
                  </p>
                  <p className="mt-1 break-all font-mono text-[11px] text-rp-primary">
                    SHA-256: {activeRecord.documentDigestSha256}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Customer Information Management */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Customer Information Management
              </CardTitle>
              <CardDescription>
                Manage verified profile fields and review status (logged to Behavioural Intelligence)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit-full-name"
                      className="mb-1 block text-xs text-rp-text-secondary"
                    >
                      Full Name
                    </label>
                    <Input
                      id="edit-full-name"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                    />
                    {editErrors.fullName ? (
                      <p className="mt-1 text-xs text-rp-critical">
                        {editErrors.fullName}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor="edit-phone"
                      className="mb-1 block text-xs text-rp-text-secondary"
                    >
                      Phone Number
                    </label>
                    <Input
                      id="edit-phone"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                    />
                    {editErrors.phone ? (
                      <p className="mt-1 text-xs text-rp-critical">
                        {editErrors.phone}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="edit-email"
                    className="mb-1 block text-xs text-rp-text-secondary"
                  >
                    Email Address
                  </label>
                  <Input
                    id="edit-email"
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                  />
                  {editErrors.email ? (
                    <p className="mt-1 text-xs text-rp-critical">
                      {editErrors.email}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit-account-status"
                      className="mb-1 block text-xs text-rp-text-secondary"
                    >
                      Account Status
                    </label>
                    <select
                      id="edit-account-status"
                      value={editAccountStatus}
                      onChange={(e) =>
                        setEditAccountStatus(e.target.value as AccountStatus)
                      }
                      className="h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-3 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
                    >
                      <option value="active">Active</option>
                      <option value="under_review">Under Review</option>
                      <option value="restricted">Restricted</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="edit-ver-status"
                      className="mb-1 block text-xs text-rp-text-secondary"
                    >
                      KYC Verification Status
                    </label>
                    <select
                      id="edit-ver-status"
                      value={editVerificationStatus}
                      onChange={(e) =>
                        setEditVerificationStatus(
                          e.target.value as OnboardingVerificationStatus,
                        )
                      }
                      className="h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-3 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="pending_documents">Pending Documents</option>
                      <option value="under_review">Under Review</option>
                      <option value="verified">Verified</option>
                      <option value="flagged">Flagged</option>
                    </select>
                  </div>
                </div>

                {activeRecord.suspiciousIndicators.length > 0 ? (
                  <div className="space-y-2 rounded-lg border border-rp-warning/40 bg-rp-warning/10 p-3">
                    <p className="text-xs font-semibold text-amber-200">
                      Suspicious Onboarding Indicators (Explainable)
                    </p>
                    {activeRecord.suspiciousIndicators.map((ind) => (
                      <div
                        key={ind.id}
                        className="flex items-start justify-between gap-2 text-xs text-rp-text-secondary"
                      >
                        <div>
                          <p className="font-medium text-rp-text">{ind.label}</p>
                          <p>{ind.description}</p>
                        </div>
                        <RiskBadge level={ind.severity} />
                      </div>
                    ))}
                  </div>
                ) : null}

                {editErrors.form ? (
                  <p className="text-xs text-rp-critical">{editErrors.form}</p>
                ) : null}
                {profileSaveMsg ? (
                  <p className="text-xs text-rp-success">{profileSaveMsg}</p>
                ) : null}

                <div className="flex items-center justify-between pt-1">
                  <SyntheticDataBadge label="Local / Adapter State" />
                  <Button type="submit" size="sm" disabled={savingProfile}>
                    {savingProfile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Save Customer Info</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* New Customer Onboarding Registration Form */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="h-4 w-4 text-rp-primary" />
              <span>Register &amp; Onboard New Customer</span>
            </CardTitle>
            <CardDescription>
              Collects personal, contact, account, and identity document SHA-256 digest using Zod validation
            </CardDescription>
          </div>
          <SyntheticDataBadge label="Persists via Adapter" />
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleCreateCustomer(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  htmlFor="onb-name"
                  className="mb-1 block text-xs text-rp-text-secondary"
                >
                  Full Legal Name
                </label>
                <Input
                  id="onb-name"
                  placeholder="e.g., Ananya Sharma"
                  value={fullName}
                  onFocus={markFormTouched}
                  onChange={(e) => {
                    markFormTouched();
                    setFullName(e.target.value);
                  }}
                />
                {fieldErrors.fullName ? (
                  <p className="mt-1 text-xs text-rp-critical">
                    {fieldErrors.fullName}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="onb-email"
                  className="mb-1 block text-xs text-rp-text-secondary"
                >
                  Email Address
                </label>
                <Input
                  id="onb-email"
                  type="email"
                  placeholder="name@domain.com"
                  value={email}
                  onFocus={markFormTouched}
                  onChange={(e) => {
                    markFormTouched();
                    setEmail(e.target.value);
                  }}
                />
                {fieldErrors.email ? (
                  <p className="mt-1 text-xs text-rp-critical">
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="onb-phone"
                  className="mb-1 block text-xs text-rp-text-secondary"
                >
                  Phone Number
                </label>
                <Input
                  id="onb-phone"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onFocus={markFormTouched}
                  onChange={(e) => {
                    markFormTouched();
                    setPhone(e.target.value);
                  }}
                />
                {fieldErrors.phone ? (
                  <p className="mt-1 text-xs text-rp-critical">
                    {fieldErrors.phone}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="onb-dob"
                  className="mb-1 block text-xs text-rp-text-secondary"
                >
                  Date of Birth
                </label>
                <Input
                  id="onb-dob"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => {
                    markFormTouched();
                    setDateOfBirth(e.target.value);
                  }}
                />
                {fieldErrors.dateOfBirth ? (
                  <p className="mt-1 text-xs text-rp-critical">
                    {fieldErrors.dateOfBirth}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="onb-country"
                  className="mb-1 block text-xs text-rp-text-secondary"
                >
                  Country of Residence
                </label>
                <Input
                  id="onb-country"
                  value={country}
                  onChange={(e) => {
                    markFormTouched();
                    setCountry(e.target.value);
                  }}
                />
                {fieldErrors.country ? (
                  <p className="mt-1 text-xs text-rp-critical">
                    {fieldErrors.country}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="onb-acct-type"
                    className="mb-1 block text-xs text-rp-text-secondary"
                  >
                    Account Type
                  </label>
                  <select
                    id="onb-acct-type"
                    value={accountType}
                    onChange={(e) => {
                      markFormTouched();
                      setAccountType(e.target.value as CustomerAccountType);
                    }}
                    className="h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-2.5 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
                  >
                    <option value="checking">Checking</option>
                    <option value="savings">Savings</option>
                    <option value="business_basic">Business</option>
                    <option value="wealth">Wealth</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="onb-volume"
                    className="mb-1 block text-xs text-rp-text-secondary"
                  >
                    Est. Monthly Volume
                  </label>
                  <select
                    id="onb-volume"
                    value={monthlyVolumeTier}
                    onChange={(e) => {
                      markFormTouched();
                      setMonthlyVolumeTier(e.target.value as MonthlyVolumeTier);
                    }}
                    className="h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-2.5 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
                  >
                    <option value="under_5k">&lt; $5k</option>
                    <option value="5k_to_25k">$5k – $25k</option>
                    <option value="25k_to_100k">$25k – $100k</option>
                    <option value="over_100k">&gt; $100k</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Identity Document Upload & SHA-256 Digest */}
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="onb-doc-type"
                    className="mb-1 block text-xs text-rp-text-secondary"
                  >
                    Identity Document Type
                  </label>
                  <select
                    id="onb-doc-type"
                    value={documentType}
                    onChange={(e) => {
                      markFormTouched();
                      setDocumentType(e.target.value as IdentityDocumentType);
                    }}
                    className="h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-3 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
                  >
                    <option value="passport">Passport</option>
                    <option value="national_id">National ID</option>
                    <option value="drivers_license">Driver&apos;s License</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="onb-doc-file"
                    className="mb-1 block text-xs text-rp-text-secondary"
                  >
                    Upload Document (JPEG, PNG, or PDF · Max 5 MB · Hashed client-side via SHA-256)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      htmlFor="onb-doc-file"
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-rp-border bg-rp-card px-3 py-2 text-xs font-medium text-rp-text hover:bg-rp-card-elevated"
                    >
                      <Upload className="h-3.5 w-3.5 text-rp-primary" />
                      <span>
                        {hashingDoc
                          ? "Computing SHA-256..."
                          : docMeta
                            ? docMeta.fileName
                            : "Choose Identity Document"}
                      </span>
                    </label>
                    <input
                      id="onb-doc-file"
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      className="sr-only"
                      onChange={(e) => void handleDocumentChange(e)}
                    />
                    {docMeta ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-rp-success">
                        <FileCheck2 className="h-3.5 w-3.5" />
                        <span>
                          {Math.round(docMeta.fileSizeBytes / 1024)} KB · Digest Ready
                        </span>
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              {docMeta ? (
                <p className="mt-2 break-all font-mono text-[11px] text-rp-primary">
                  Client SHA-256 Digest: {docMeta.sha256}
                </p>
              ) : null}
              {docError ? (
                <p className="mt-2 text-xs text-rp-critical">{docError}</p>
              ) : null}
              {fieldErrors.documentFileName ||
              fieldErrors.documentDigestSha256 ||
              fieldErrors.documentMimeType ||
              fieldErrors.documentFileSizeBytes ? (
                <p className="mt-2 text-xs text-rp-critical">
                  {fieldErrors.documentFileName ??
                    fieldErrors.documentMimeType ??
                    fieldErrors.documentFileSizeBytes ??
                    fieldErrors.documentDigestSha256}
                </p>
              ) : null}
            </div>

            {fieldErrors.form ? (
              <p className="text-xs text-rp-critical">{fieldErrors.form}</p>
            ) : null}
            {submitMessage ? (
              <p className="text-xs text-rp-success">{submitMessage}</p>
            ) : null}

            <div className="flex justify-end">
              <Button type="submit" disabled={submitting || hashingDoc}>
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                <span>Submit Customer Onboarding</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
