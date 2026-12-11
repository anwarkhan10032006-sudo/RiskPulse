"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Fingerprint,
  Laptop,
  Network,
  ScanFace,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/contexts/AuthContext";
import { BehaviouralAndAtoPanel } from "@/features/customer-intelligence/components/behaviour/BehaviouralAndAtoPanel";
import { FaceAndLivenessPanel } from "@/features/customer-intelligence/components/biometrics/FaceAndLivenessPanel";
import { DeviceAndSignaturePanel } from "@/features/customer-intelligence/components/devices/DeviceAndSignaturePanel";
import { ModuleCapabilityStatus } from "@/features/customer-intelligence/components/ModuleCapabilityStatus";
import { CustomerOnboardingPanel } from "@/features/customer-intelligence/components/onboarding/CustomerOnboardingPanel";
import { PROPOSED_PERSON2_ENDPOINTS } from "@/features/customer-intelligence/data/syntheticFoundation";
import { evaluateAccountTakeoverRisk } from "@/features/customer-intelligence/services/atoCorrelation";
import {
  analyzeBehaviouralDrift,
  createSanitizedBehaviourEvent,
  seedBehaviourBaselineForCustomer,
} from "@/features/customer-intelligence/services/behaviourTracker";
import {
  composeCustomerSignalSummary,
  createCustomerRemote,
  fetchCustomerBehaviourRemote,
  fetchCustomerDevicesRemote,
  ingestBehaviourEventRemote,
  loadCustomerDirectoryForIntel,
  registerCustomerDeviceRemote,
  updateCustomerRemote,
} from "@/features/customer-intelligence/services/customerIntelApi";
import {
  appendDeviceSignatureEvent,
  bindCryptographicKeyToDevice,
  registerOrUpdateDeviceRecord,
  seedSyntheticDevicesFromCustomer,
} from "@/features/customer-intelligence/services/deviceService";
import { createInitialOnboardingRecordFromCustomer } from "@/features/customer-intelligence/services/onboardingService";
import type {
  BackendContractStatus,
  BiometricVerificationSummary,
  CustomerIntelligenceSectionId,
  DeviceRecord,
  DigitalSignatureVerificationResult,
  OnboardingRecord,
  PermittedDeviceMetadata,
  SanitizedBehaviourEvent,
} from "@/features/customer-intelligence/types";
import type { CustomerSummary } from "@/types/risk";

interface CustomerRuntimeState {
  customer: CustomerSummary;
  onboarding: OnboardingRecord;
  devices: DeviceRecord[];
  lastSignatureResult: DigitalSignatureVerificationResult | null;
  biometricSummary: BiometricVerificationSummary;
  baselineAvgFormSeconds: number;
  baselineSessionFrequency24h: number;
  baselineProfileModsPerSession: number;
  sessionCount30d: number;
  currentSessionFrequency24h: number;
  behaviourEvents: SanitizedBehaviourEvent[];
}

function buildInitialRuntimeState(
  customer: CustomerSummary,
  sessionId: string,
): CustomerRuntimeState {
  const onboarding = createInitialOnboardingRecordFromCustomer(customer);
  const devices = seedSyntheticDevicesFromCustomer(customer);
  const seedBeh = seedBehaviourBaselineForCustomer(customer);

  const sessionStartEvent = createSanitizedBehaviourEvent({
    customerId: customer.id,
    sessionId,
    eventType: "SESSION_START",
    targetSection: "overview",
    metadata: { source: "workspace_init" },
  });

  return {
    customer,
    onboarding,
    devices,
    lastSignatureResult: null,
    biometricSummary: {
      customerId: customer.id,
      consentGranted: false,
      faceDetectionStatus: "not_started",
      faceMatchStatus: "not_started",
      matchConfidence: null,
      livenessStatus: "not_started",
      presentationAttackNote:
        "Prototype heuristic liveness not yet executed.",
      isSynthetic: true,
    },
    baselineAvgFormSeconds: seedBeh.baselineAvgFormSeconds,
    baselineSessionFrequency24h: seedBeh.baselineSessionFrequency24h,
    baselineProfileModsPerSession: seedBeh.baselineProfileModsPerSession,
    sessionCount30d: seedBeh.sessionCount30d,
    currentSessionFrequency24h: 1,
    behaviourEvents: [sessionStartEvent, ...seedBeh.initialEvents],
  };
}

const SECTION_TABS: Array<{
  id: CustomerIntelligenceSectionId;
  label: string;
  badgeText: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "overview",
    label: "Overview & Contracts",
    badgeText: "Summary",
    icon: Fingerprint,
  },
  {
    id: "onboarding",
    label: "Onboarding & Info",
    badgeText: "Core",
    icon: UserCheck,
  },
  {
    id: "devices-signatures",
    label: "Devices & ECDSA Keys",
    badgeText: "WebCrypto",
    icon: Laptop,
  },
  {
    id: "biometrics-liveness",
    label: "Face & Liveness",
    badgeText: "Prototype",
    icon: ScanFace,
  },
  {
    id: "behaviour-ato",
    label: "Behaviour & ATO",
    badgeText: "Multi-Signal",
    icon: ShieldAlert,
  },
];

export function CustomerIntelligenceWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlCustomerId = searchParams.get("customerId") ?? "";
  const { user, appPrefs } = useAuth();

  const [sessionId] = React.useState(() => `sess_${Date.now().toString(36)}`);

  const [activeTab, setActiveTab] =
    React.useState<CustomerIntelligenceSectionId>("overview");
  const [directory, setDirectory] = React.useState<CustomerSummary[]>([]);
  const [runtimeMap, setRuntimeMap] = React.useState<
    Record<string, CustomerRuntimeState>
  >({});
  const [selectedCustomerId, setSelectedCustomerId] =
    React.useState<string>(urlCustomerId);
  const [backendStatus, setBackendStatus] =
    React.useState<BackendContractStatus>("awaiting_contract");
  const [isSynthetic, setIsSynthetic] = React.useState<boolean>(true);
  const [notice, setNotice] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadDirectory = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dirRes = await loadCustomerDirectoryForIntel();
      setDirectory(dirRes.data);
      setBackendStatus(dirRes.backendStatus);
      setIsSynthetic(dirRes.isSynthetic);
      setNotice(dirRes.notice);
      setRuntimeMap((prev) => {
        const next = { ...prev };
        for (const cust of dirRes.data) {
          if (!next[cust.id]) {
            next[cust.id] = buildInitialRuntimeState(
              cust,
              sessionId,
            );
          }
        }
        return next;
      });
      setSelectedCustomerId((prev) => {
        if (urlCustomerId) return urlCustomerId;
        if (prev) return prev;
        return dirRes.data[0]?.id ?? "";
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to initialize Customer Intelligence workspace.",
      );
    } finally {
      setLoading(false);
    }
  }, [urlCustomerId, sessionId]);

  React.useEffect(() => {
    let active = true;
    void loadCustomerDirectoryForIntel()
      .then((dirRes) => {
        if (!active) return;
        setDirectory(dirRes.data);
        setBackendStatus(dirRes.backendStatus);
        setIsSynthetic(dirRes.isSynthetic);
        setNotice(dirRes.notice);
        setRuntimeMap((prev) => {
          const next = { ...prev };
          for (const cust of dirRes.data) {
            if (!next[cust.id]) {
              next[cust.id] = buildInitialRuntimeState(
                cust,
                sessionId,
              );
            }
          }
          return next;
        });
        setSelectedCustomerId(
          urlCustomerId || dirRes.data[0]?.id || "",
        );
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to initialize Customer Intelligence workspace.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [urlCustomerId, sessionId]);

  React.useEffect(() => {
    if (!selectedCustomerId) return;
    let active = true;
    void Promise.all([
      fetchCustomerDevicesRemote(selectedCustomerId),
      fetchCustomerBehaviourRemote(selectedCustomerId),
    ])
      .then(([devicesRes, behaviourRes]) => {
        if (!active) return;
        if (!devicesRes && !behaviourRes) return;
        setRuntimeMap((prev) => {
          const current = prev[selectedCustomerId];
          if (!current) return prev;
          return {
            ...prev,
            [selectedCustomerId]: {
              ...current,
              devices: devicesRes ? devicesRes.devices : current.devices,
              behaviourEvents:
                behaviourRes && behaviourRes.events.length > 0
                  ? behaviourRes.events
                  : current.behaviourEvents,
            },
          };
        });
      })
      .catch(() => {
        // Keep session runtime state if customer telemetry lookup fails
      });
    return () => {
      active = false;
    };
  }, [selectedCustomerId]);

  const activeState = selectedCustomerId
    ? runtimeMap[selectedCustomerId] ?? null
    : null;

  const behaviourSummary = React.useMemo(() => {
    if (!activeState) return null;
    return analyzeBehaviouralDrift({
      customerId: activeState.customer.id,
      events: activeState.behaviourEvents,
      baselineAvgFormSeconds: activeState.baselineAvgFormSeconds,
      baselineSessionFrequency24h: activeState.baselineSessionFrequency24h,
      baselineProfileModsPerSession: activeState.baselineProfileModsPerSession,
      sessionCount30d: activeState.sessionCount30d,
      currentSessionFrequency24h: activeState.currentSessionFrequency24h,
    });
  }, [activeState]);

  const atoAssessment = React.useMemo(() => {
    if (!activeState || !behaviourSummary) return null;
    return evaluateAccountTakeoverRisk({
      customer: activeState.customer,
      devices: activeState.devices,
      lastSignatureResult: activeState.lastSignatureResult,
      behaviourSummary,
      biometricSummary: activeState.biometricSummary,
    });
  }, [activeState, behaviourSummary]);

  const signalSummary = React.useMemo(() => {
    if (!activeState || !behaviourSummary || !atoAssessment) return null;
    return composeCustomerSignalSummary({
      customer: activeState.customer,
      onboarding: activeState.onboarding,
      devices: activeState.devices,
      lastSignatureResult: activeState.lastSignatureResult,
      biometricSummary: activeState.biometricSummary,
      behaviourSummary,
      atoAssessment,
    });
  }, [activeState, behaviourSummary, atoAssessment]);

  const knownDocumentDigests = React.useMemo(() => {
    const digests = new Set<string>();
    for (const item of Object.values(runtimeMap)) {
      if (item.onboarding.documentDigestSha256) {
        digests.add(item.onboarding.documentDigestSha256.toLowerCase());
      }
    }
    return digests;
  }, [runtimeMap]);

  const handleSelectCustomer = (nextId: string) => {
    setSelectedCustomerId(nextId);
    if (!nextId) {
      router.replace("/customer-intelligence");
      return;
    }
    router.replace(
      `/customer-intelligence?customerId=${encodeURIComponent(nextId)}`,
    );
  };

  const handleTabSelect = (nextTab: CustomerIntelligenceSectionId) => {
    setActiveTab(nextTab);
    if (!selectedCustomerId) return;
    setRuntimeMap((prev) => {
      const current = prev[selectedCustomerId];
      if (!current) return prev;
      const navEvent = createSanitizedBehaviourEvent({
        customerId: selectedCustomerId,
        sessionId,
        eventType: "SECTION_NAVIGATION",
        targetSection: nextTab,
      });
      void ingestBehaviourEventRemote(navEvent);
      return {
        ...prev,
        [selectedCustomerId]: {
          ...current,
          behaviourEvents: [navEvent, ...current.behaviourEvents],
        },
      };
    });
  };

  const handleOnboardingCreated = async (
    record: OnboardingRecord,
    durationSeconds: number,
  ) => {
    const remoteCustomer = await createCustomerRemote(record);
    const resolvedCustomerId = remoteCustomer.customerId;
    const syncedRecord: OnboardingRecord = {
      ...record,
      customerId: resolvedCustomerId,
      isSynthetic: remoteCustomer.isSynthetic,
    };

    const newCustomer: CustomerSummary = {
      id: resolvedCustomerId,
      name: syncedRecord.fullName,
      email: syncedRecord.email,
      registeredAt: syncedRecord.updatedAt.slice(0, 10),
      accountStatus: syncedRecord.accountStatus,
      riskScore: syncedRecord.suspiciousIndicators.length > 0 ? 58 : 18,
      riskLevel: syncedRecord.suspiciousIndicators.length > 0 ? "medium" : "low",
      deviceSummary: "Pending Device Registration",
      lastActivityAt: syncedRecord.updatedAt,
      recentActivitySummary: remoteCustomer.isSynthetic
        ? "Customer onboarding submitted via synthetic adapter"
        : "Customer created in PostgreSQL via POST /api/customers",
      indicators: syncedRecord.suspiciousIndicators,
      isSynthetic: remoteCustomer.isSynthetic,
    };

    const seedBeh = seedBehaviourBaselineForCustomer(newCustomer);
    const submitEvent = createSanitizedBehaviourEvent({
      customerId: resolvedCustomerId,
      sessionId,
      eventType: "ONBOARDING_SUBMITTED",
      targetSection: "onboarding",
      durationMs: Math.round(durationSeconds * 1000),
      metadata: {
        indicatorCount: syncedRecord.suspiciousIndicators.length,
        hasDocumentDigest: Boolean(syncedRecord.documentDigestSha256),
      },
    });
    void ingestBehaviourEventRemote(submitEvent);

    setDirectory((prev) => [newCustomer, ...prev]);
    setRuntimeMap((prev) => ({
      ...prev,
      [resolvedCustomerId]: {
        customer: newCustomer,
        onboarding: syncedRecord,
        devices: [],
        lastSignatureResult: null,
        biometricSummary: {
          customerId: resolvedCustomerId,
          consentGranted: false,
          faceDetectionStatus: "not_started",
          faceMatchStatus: "not_started",
          matchConfidence: null,
          livenessStatus: "not_started",
          presentationAttackNote: "Not yet evaluated.",
          isSynthetic: true,
        },
        baselineAvgFormSeconds: seedBeh.baselineAvgFormSeconds,
        baselineSessionFrequency24h: seedBeh.baselineSessionFrequency24h,
        baselineProfileModsPerSession: seedBeh.baselineProfileModsPerSession,
        sessionCount30d: 1,
        currentSessionFrequency24h: 1,
        behaviourEvents: [submitEvent],
      },
    }));
    handleSelectCustomer(resolvedCustomerId);
  };

  const handleProfileUpdated = async (
    custId: string,
    updated: OnboardingRecord,
  ) => {
    const remoteResult = await updateCustomerRemote(custId, updated);
    const syncedUpdated: OnboardingRecord = {
      ...updated,
      isSynthetic: remoteResult.isSynthetic,
    };

    setDirectory((prev) =>
      prev.map((c) =>
        c.id === custId
          ? {
              ...c,
              name: syncedUpdated.fullName,
              email: syncedUpdated.email,
              accountStatus: syncedUpdated.accountStatus,
              lastActivityAt: syncedUpdated.updatedAt,
            }
          : c,
      ),
    );
    setRuntimeMap((prev) => {
      const current = prev[custId];
      if (!current) return prev;
      const modEvent = createSanitizedBehaviourEvent({
        customerId: custId,
        sessionId,
        eventType: "PROFILE_MODIFIED",
        targetSection: "onboarding",
        metadata: { verificationStatus: syncedUpdated.verificationStatus },
      });
      void ingestBehaviourEventRemote(modEvent);
      return {
        ...prev,
        [custId]: {
          ...current,
          customer: {
            ...current.customer,
            name: syncedUpdated.fullName,
            email: syncedUpdated.email,
            accountStatus: syncedUpdated.accountStatus,
            lastActivityAt: syncedUpdated.updatedAt,
          },
          onboarding: syncedUpdated,
          behaviourEvents: [modEvent, ...current.behaviourEvents],
        },
      };
    });
  };

  const handleRegisterDevice = async (metadata: PermittedDeviceMetadata) => {
    if (!selectedCustomerId) return;
    const remoteRes = await registerCustomerDeviceRemote({
      customerId: selectedCustomerId,
      fingerprintHash: metadata.deviceReference,
      deviceName: `${metadata.platformSummary} (${metadata.viewportClass})`,
      os: metadata.platformSummary,
      browser: metadata.browserFamily,
      isTrusted: metadata.isSecureContext,
    });

    setRuntimeMap((prev) => {
      const current = prev[selectedCustomerId];
      if (!current) return prev;
      const localEval = registerOrUpdateDeviceRecord(
        selectedCustomerId,
        metadata,
        current.devices,
      );
      const record = remoteRes ? remoteRes.device : localEval.record;
      const nextDevices = current.devices.some(
        (d) =>
          d.deviceId === record.deviceId ||
          d.deviceReference === record.deviceReference,
      )
        ? current.devices.map((d) =>
            d.deviceId === record.deviceId ||
            d.deviceReference === record.deviceReference
              ? record
              : d,
          )
        : [record, ...current.devices];

      const devEvent = createSanitizedBehaviourEvent({
        customerId: selectedCustomerId,
        sessionId,
        eventType: "DEVICE_REGISTERED",
        targetSection: "devices-signatures",
        metadata: { isNewDevice: localEval.isNewDevice, trustLevel: record.trustLevel },
      });
      void ingestBehaviourEventRemote(devEvent);

      return {
        ...prev,
        [selectedCustomerId]: {
          ...current,
          devices: nextDevices,
          behaviourEvents: [devEvent, ...current.behaviourEvents],
        },
      };
    });
  };

  const handleSimulateNewDeviceScenario = () => {
    void handleRegisterDevice({
      deviceReference: `devref_sim_${Date.now().toString(36).slice(-6)}`,
      platformSummary: "Linux Desktop (Simulated)",
      browserFamily: "Firefox Nightly (Simulated)",
      viewportClass: "desktop",
      timezone: "America/Sao_Paulo",
      language: "pt-BR",
      concurrencyBucket: "high",
      isSecureContext: true,
      collectedAt: new Date().toISOString(),
    });
  };

  const handleBindKeyToDevice = async (
    deviceId: string,
    keyId: string,
    fingerprintSha256: string,
    publicKeyPem: string,
  ) => {
    if (!selectedCustomerId) return;
    const targetDevice = runtimeMap[selectedCustomerId]?.devices.find(
      (d) => d.deviceId === deviceId,
    );
    const remoteRes = targetDevice
      ? await registerCustomerDeviceRemote({
          customerId: selectedCustomerId,
          fingerprintHash: targetDevice.deviceReference,
          deviceName: targetDevice.platformSummary,
          os: targetDevice.platformSummary,
          browser: targetDevice.browserFamily,
          isTrusted: true,
          publicKeyPem,
        })
      : null;

    setRuntimeMap((prev) => {
      const current = prev[selectedCustomerId];
      if (!current) return prev;
      return {
        ...prev,
        [selectedCustomerId]: {
          ...current,
          devices: current.devices.map((d) => {
            if (d.deviceId !== deviceId) return d;
            const bound = bindCryptographicKeyToDevice(
              d,
              keyId,
              fingerprintSha256,
            );
            return remoteRes
              ? {
                  ...bound,
                  deviceId: remoteRes.device.deviceId,
                  isSynthetic: false,
                }
              : bound;
          }),
        },
      };
    });
  };

  const handleSignatureVerified = (
    deviceId: string,
    result: DigitalSignatureVerificationResult,
  ) => {
    if (!selectedCustomerId) return;
    setRuntimeMap((prev) => {
      const current = prev[selectedCustomerId];
      if (!current) return prev;
      const sigEvent = createSanitizedBehaviourEvent({
        customerId: selectedCustomerId,
        sessionId,
        eventType: "SIGNATURE_CHALLENGE",
        targetSection: "devices-signatures",
        metadata: { verified: result.verified },
      });
      return {
        ...prev,
        [selectedCustomerId]: {
          ...current,
          lastSignatureResult: result,
          devices: current.devices.map((d) =>
            d.deviceId === deviceId
              ? appendDeviceSignatureEvent(
                  d,
                  result.verified,
                  result.verified
                    ? `Challenge ${result.challengeId} verified via ECDSA P-256.`
                    : `Challenge ${result.challengeId} rejected: ${result.rejectionReason ?? "invalid"}`,
                )
              : d,
          ),
          behaviourEvents: [sigEvent, ...current.behaviourEvents],
        },
      };
    });
  };

  const handleBiometricUpdated = (nextBio: BiometricVerificationSummary) => {
    if (!selectedCustomerId) return;
    setRuntimeMap((prev) => {
      const current = prev[selectedCustomerId];
      if (!current) return prev;
      const bioEvent = createSanitizedBehaviourEvent({
        customerId: selectedCustomerId,
        sessionId,
        eventType: "BIOMETRIC_CHECK",
        targetSection: "biometrics-liveness",
        metadata: {
          faceDetectionStatus: nextBio.faceDetectionStatus,
          livenessStatus: nextBio.livenessStatus,
        },
      });
      return {
        ...prev,
        [selectedCustomerId]: {
          ...current,
          biometricSummary: nextBio,
          behaviourEvents: [bioEvent, ...current.behaviourEvents],
        },
      };
    });
  };

  const handleSimulateDriftBurst = () => {
    if (!selectedCustomerId) return;
    setRuntimeMap((prev) => {
      const current = prev[selectedCustomerId];
      if (!current) return prev;
      const mod1 = createSanitizedBehaviourEvent({
        customerId: selectedCustomerId,
        sessionId,
        eventType: "PROFILE_MODIFIED",
        targetSection: "onboarding",
        metadata: { simulated: true },
      });
      const mod2 = createSanitizedBehaviourEvent({
        customerId: selectedCustomerId,
        sessionId,
        eventType: "PROFILE_MODIFIED",
        targetSection: "onboarding",
        metadata: { simulated: true },
      });
      const fastSubmit = createSanitizedBehaviourEvent({
        customerId: selectedCustomerId,
        sessionId,
        eventType: "ONBOARDING_SUBMITTED",
        targetSection: "onboarding",
        durationMs: 4200,
        metadata: { simulated: true },
      });
      const burst = createSanitizedBehaviourEvent({
        customerId: selectedCustomerId,
        sessionId,
        eventType: "RAPID_ACTION_BURST",
        targetSection: "behaviour-ato",
        metadata: { simulated: true },
      });

      return {
        ...prev,
        [selectedCustomerId]: {
          ...current,
          currentSessionFrequency24h: current.currentSessionFrequency24h + 4,
          behaviourEvents: [
            burst,
            fastSubmit,
            mod2,
            mod1,
            ...current.behaviourEvents,
          ],
        },
      };
    });
  };

  if (loading) {
    return (
      <LoadingState
        title="Initializing Customer Intelligence module..."
        description="Loading customer records, security controls, and capability telemetry."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Customer Intelligence Initialization Error"
        message={error}
        onRetry={() => void loadDirectory()}
      />
    );
  }

  const canInvestigate = user.role === "Admin" || user.role === "Investigator";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Intelligence &amp; Security"
        description="Customer onboarding, device posture, Web Crypto ECDSA P-256 signatures, consent-gated face/liveness checks, behavioural drift, and multi-signal ATO correlation."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">Person 3 Module Active</Badge>
            {isSynthetic && appPrefs.showSyntheticBadges ? (
              <SyntheticDataBadge />
            ) : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link
                href={
                  selectedCustomerId
                    ? `/customers/${selectedCustomerId}`
                    : "/customers"
                }
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>
                  {selectedCustomerId
                    ? "Back to Customer Profile"
                    : "Customer Directory"}
                </span>
              </Link>
            </Button>
            {selectedCustomerId && canInvestigate ? (
              <Button asChild size="sm">
                <Link
                  href={`/fraud-intelligence?customerId=${encodeURIComponent(selectedCustomerId)}`}
                >
                  <Network className="h-3.5 w-3.5" />
                  <span>Fraud Investigation (P4)</span>
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Customer Context Selector */}
      <Card className="border-rp-primary/35">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">
              {signalSummary
                ? `Active Subject: ${signalSummary.customerName ?? signalSummary.customerId} (${signalSummary.customerId})`
                : "Select a Customer Context"}
            </CardTitle>
            <CardDescription>
              All onboarding, device, ECDSA key, biometric, behavioural, and ATO signals stay synchronized for this customer ID.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ci-customer-select" className="sr-only">
              Select customer
            </label>
            <select
              id="ci-customer-select"
              value={selectedCustomerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="h-9 rounded-lg border border-rp-border bg-rp-sidebar px-3 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
            >
              <option value="">-- Select Customer --</option>
              {directory.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id} · {item.name} ({item.riskLevel})
                </option>
              ))}
            </select>
            {signalSummary ? (
              <>
                <RiskBadge
                  level={signalSummary.riskLevel}
                  score={signalSummary.riskScore}
                />
                {signalSummary.accountStatus ? (
                  <StatusBadge status={signalSummary.accountStatus} />
                ) : null}
              </>
            ) : null}
          </div>
        </CardHeader>
        {notice ? (
          <CardContent className="text-xs text-rp-text-secondary">
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/70 p-3">
              {notice}
            </div>
          </CardContent>
        ) : null}
      </Card>

      <ModuleCapabilityStatus backendStatus={backendStatus} />

      {/* Workspace Section Tabs */}
      <div
        role="tablist"
        aria-label="Customer Intelligence Sections"
        className="flex flex-wrap gap-2 border-b border-rp-border pb-3"
      >
        {SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleTabSelect(tab.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                isSelected
                  ? "border-rp-primary/60 bg-rp-primary/15 text-rp-text"
                  : "border-rp-border bg-rp-card text-rp-text-secondary hover:bg-rp-card-elevated hover:text-rp-text"
              }`}
            >
              <Icon className="h-3.5 w-3.5 text-rp-primary" />
              <span>{tab.label}</span>
              <Badge variant={isSelected ? "default" : "neutral"}>
                {tab.badgeText}
              </Badge>
            </button>
          );
        })}
      </div>

      {/* Overview & Contracts */}
      {activeTab === "overview" ? (
        <div className="space-y-6">
          {signalSummary ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Live Person 4 Handoff Contract (CustomerIntelligenceSignalSummary)
                  </CardTitle>
                  <CardDescription>
                    Synchronized read-model consumed by Fraud Investigation (/fraud-intelligence)
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-rp-border bg-rp-sidebar/70 p-3">
                    <div>
                      <span className="text-rp-text-muted">Onboarding Status</span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.onboardingStatus}
                      </p>
                    </div>
                    <div>
                      <span className="text-rp-text-muted">
                        Devices &amp; Trust
                      </span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.registeredDeviceCount} ·{" "}
                        {signalSummary.deviceTrustLevel}
                      </p>
                    </div>
                    <div>
                      <span className="text-rp-text-muted">Face / Liveness</span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.faceVerificationStatus} /{" "}
                        {signalSummary.livenessCheckStatus}
                      </p>
                    </div>
                    <div>
                      <span className="text-rp-text-muted">ECDSA Key Verified</span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.digitalSignatureVerified
                          ? "Verified (key possession)"
                          : "Not yet verified"}
                      </p>
                    </div>
                    <div className="col-span-2 border-t border-rp-border pt-2">
                      <span className="text-rp-text-muted">
                        Corroborated Multi-Signal ATO Flag
                      </span>
                      <p className="mt-0.5 font-medium text-rp-text">
                        {signalSummary.corroboratedAtoRisk
                          ? `Elevated (${signalSummary.atoSignals.length} supporting indicators)`
                          : "Not triggered"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Explainable Supporting Evidence
                  </CardTitle>
                  <CardDescription>
                    Aggregated across onboarding, devices, biometrics, and behaviour
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {signalSummary.atoSignals.length > 0 ? (
                    <ul className="space-y-2 text-xs text-rp-text-secondary">
                      {signalSummary.atoSignals.map((sig) => (
                        <li key={sig} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rp-warning" />
                          <span>{sig}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-rp-success">
                      No active multi-signal ATO evidence for this customer.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Person 2 Backend API Contracts (Adapter-Ready)
              </CardTitle>
              <CardDescription>
                Client logic runs independently via isolated adapters while awaiting{" "}
                <code className="text-rp-primary">origin/Backend</code>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Method</TableHead>
                    <TableHead>Proposed Path</TableHead>
                    <TableHead>Domain</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PROPOSED_PERSON2_ENDPOINTS.map((ep) => (
                    <TableRow key={ep.id}>
                      <TableCell>
                        <Badge variant="info">{ep.method}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-rp-text">
                        {ep.path}
                      </TableCell>
                      <TableCell className="capitalize text-xs text-rp-text-secondary">
                        {ep.domain}
                      </TableCell>
                      <TableCell className="text-xs text-rp-text-secondary">
                        {ep.purpose}
                      </TableCell>
                      <TableCell>
                        <Badge variant="warning">Adapter Fallback</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {activeTab === "onboarding" ? (
        <CustomerOnboardingPanel
          key={activeState?.onboarding.customerId ?? "none"}
          activeRecord={activeState?.onboarding ?? null}
          knownDocumentDigests={knownDocumentDigests}
          onOnboardingCreated={handleOnboardingCreated}
          onProfileUpdated={handleProfileUpdated}
          onFormStarted={() => {
            if (!selectedCustomerId) return;
            setRuntimeMap((prev) => {
              const current = prev[selectedCustomerId];
              if (!current) return prev;
              const startEvent = createSanitizedBehaviourEvent({
                customerId: selectedCustomerId,
                sessionId,
                eventType: "ONBOARDING_STARTED",
                targetSection: "onboarding",
              });
              return {
                ...prev,
                [selectedCustomerId]: {
                  ...current,
                  behaviourEvents: [startEvent, ...current.behaviourEvents],
                },
              };
            });
          }}
        />
      ) : null}

      {activeTab === "devices-signatures" && activeState ? (
        <DeviceAndSignaturePanel
          key={activeState.customer.id}
          customerId={activeState.customer.id}
          customerName={activeState.onboarding.fullName}
          devices={activeState.devices}
          onRegisterDevice={handleRegisterDevice}
          onSimulateNewDeviceScenario={handleSimulateNewDeviceScenario}
          onBindKeyToDevice={handleBindKeyToDevice}
          onSignatureVerified={handleSignatureVerified}
        />
      ) : null}

      {activeTab === "biometrics-liveness" && activeState ? (
        <FaceAndLivenessPanel
          key={activeState.customer.id}
          customerName={activeState.onboarding.fullName}
          summary={activeState.biometricSummary}
          onBiometricUpdated={handleBiometricUpdated}
        />
      ) : null}

      {activeTab === "behaviour-ato" &&
      activeState &&
      behaviourSummary &&
      atoAssessment ? (
        <BehaviouralAndAtoPanel
          customerId={activeState.customer.id}
          customerName={activeState.onboarding.fullName}
          behaviourSummary={behaviourSummary}
          atoAssessment={atoAssessment}
          devices={activeState.devices}
          canInvestigate={canInvestigate}
          onSimulateDriftBurst={handleSimulateDriftBurst}
        />
      ) : null}
    </div>
  );
}
