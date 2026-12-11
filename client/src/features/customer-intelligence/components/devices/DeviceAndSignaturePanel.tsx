"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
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
import {
  verifyDeviceSignatureRemote,
} from "@/features/customer-intelligence/services/customerIntelApi";
import {
  generateDeviceEcdsaKeyPair,
  loadStoredKeyMetadataForCustomer,
  LocalSignatureChallengeRegistry,
  p1363ToDerBase64,
  signChallengeWithStoredKey,
  spkiBase64ToPem,
  tamperBase64Signature,
} from "@/features/customer-intelligence/services/signatureService";
import type {
  DeviceRecord,
  DeviceTrustLevel,
  DigitalSignatureChallenge,
  DigitalSignatureVerificationResult,
  KeyPairMetadata,
  PermittedDeviceMetadata,
} from "@/features/customer-intelligence/types";
import { collectPermittedDeviceMetadata } from "@/features/customer-intelligence/utils/deviceCollector";

interface DeviceAndSignaturePanelProps {
  customerId: string;
  customerName: string;
  devices: DeviceRecord[];
  onRegisterDevice: (metadata: PermittedDeviceMetadata) => void | Promise<void>;
  onSimulateNewDeviceScenario: () => void;
  onBindKeyToDevice: (
    deviceId: string,
    keyId: string,
    fingerprintSha256: string,
    publicKeyPem: string,
  ) => void | Promise<void>;
  onSignatureVerified: (
    deviceId: string,
    result: DigitalSignatureVerificationResult,
  ) => void;
}

const TRUST_BADGE_META: Record<
  DeviceTrustLevel,
  { label: string; variant: "neutral" | "info" | "success" | "warning" | "critical" }
> = {
  unknown: { label: "Unknown", variant: "neutral" },
  new: { label: "New Device", variant: "info" },
  recognized: { label: "Recognized", variant: "success" },
  cryptographic_bound: { label: "Cryptographic Bound", variant: "success" },
  anomalous: { label: "Unusual Posture", variant: "warning" },
};

export function DeviceAndSignaturePanel({
  customerId,
  customerName,
  devices,
  onRegisterDevice,
  onSimulateNewDeviceScenario,
  onBindKeyToDevice,
  onSignatureVerified,
}: DeviceAndSignaturePanelProps) {
  const [liveMetadata, setLiveMetadata] =
    React.useState<PermittedDeviceMetadata | null>(null);
  const [collectingMeta, setCollectingMeta] = React.useState(false);

  const [keys, setKeys] = React.useState<KeyPairMetadata[]>([]);
  const [selectedDeviceIdState, setSelectedDeviceIdState] = React.useState<string>(
    devices[0]?.deviceId ?? "",
  );
  const selectedDeviceId = devices.some((d) => d.deviceId === selectedDeviceIdState)
    ? selectedDeviceIdState
    : (devices[0]?.deviceId ?? "");
  const [activeKeyId, setActiveKeyId] = React.useState<string>("");
  const [activeChallenge, setActiveChallenge] =
    React.useState<DigitalSignatureChallenge | null>(null);
  const [lastSignatureBase64, setLastSignatureBase64] = React.useState<string | null>(
    null,
  );
  const [verificationResult, setVerificationResult] =
    React.useState<DigitalSignatureVerificationResult | null>(null);
  const [cryptoError, setCryptoError] = React.useState<string | null>(null);
  const [busyCrypto, setBusyCrypto] = React.useState(false);

  const registryRef = React.useRef<LocalSignatureChallengeRegistry | null>(null);
  if (registryRef.current === null) {
    registryRef.current = new LocalSignatureChallengeRegistry();
  }

  React.useEffect(() => {
    let active = true;
    void collectPermittedDeviceMetadata().then((meta) => {
      if (active) setLiveMetadata(meta);
    });
    void loadStoredKeyMetadataForCustomer(customerId).then((loaded) => {
      if (!active) return;
      setKeys(loaded);
      for (const k of loaded) {
        registryRef.current?.registerPublicKey(k.keyId, k.publicKeySpkiBase64);
      }
      if (loaded[0]) {
        setActiveKeyId(loaded[0].keyId);
      } else {
        setActiveKeyId("");
      }
    });
    return () => {
      active = false;
    };
  }, [customerId]);

  const handleRegisterCurrentDevice = async () => {
    setCollectingMeta(true);
    try {
      const metadata = await collectPermittedDeviceMetadata();
      setLiveMetadata(metadata);
      await onRegisterDevice(metadata);
    } finally {
      setCollectingMeta(false);
    }
  };

  const handleGenerateKeyPair = async () => {
    if (!selectedDeviceId) {
      setCryptoError("Register or select a device before generating a device key pair.");
      return;
    }
    setCryptoError(null);
    setBusyCrypto(true);
    try {
      const { metadata } = await generateDeviceEcdsaKeyPair(
        customerId,
        selectedDeviceId,
      );
      registryRef.current?.registerPublicKey(
        metadata.keyId,
        metadata.publicKeySpkiBase64,
      );
      setKeys((prev) => [metadata, ...prev]);
      setActiveKeyId(metadata.keyId);
      const pem = spkiBase64ToPem(metadata.publicKeySpkiBase64);
      await onBindKeyToDevice(
        selectedDeviceId,
        metadata.keyId,
        metadata.publicKeyFingerprintSha256,
        pem,
      );
    } catch (err) {
      setCryptoError(
        err instanceof Error
          ? err.message
          : "Unable to generate ECDSA P-256 key pair.",
      );
    } finally {
      setBusyCrypto(false);
    }
  };

  const handleIssueAndSignChallenge = async () => {
    if (!activeKeyId || !selectedDeviceId) {
      setCryptoError("Generate or select a registered ECDSA P-256 key first.");
      return;
    }
    setCryptoError(null);
    setBusyCrypto(true);
    try {
      const registry = registryRef.current!;
      const challenge = registry.issueChallenge({
        customerId,
        deviceId: selectedDeviceId,
        keyId: activeKeyId,
      });
      setActiveChallenge(challenge);

      const sigBase64 = await signChallengeWithStoredKey(
        activeKeyId,
        challenge.canonicalPayload,
      );
      setLastSignatureBase64(sigBase64);

      const localRes = await registry.verifySignature({
        keyId: activeKeyId,
        challengeId: challenge.challengeId,
        payloadToVerify: challenge.canonicalPayload,
        signatureBase64: sigBase64,
      });

      let finalResult = localRes;
      if (localRes.verified) {
        const derSigBase64 = p1363ToDerBase64(sigBase64);
        const serverRes = await verifyDeviceSignatureRemote({
          deviceId: selectedDeviceId,
          keyId: activeKeyId,
          challengeId: challenge.challengeId,
          challenge: challenge.canonicalPayload,
          derSignatureBase64: derSigBase64,
        });
        if (serverRes) {
          finalResult = serverRes;
        }
      }

      setVerificationResult(finalResult);
      onSignatureVerified(selectedDeviceId, finalResult);
    } catch (err) {
      setCryptoError(
        err instanceof Error
          ? err.message
          : "Signature generation or verification failed.",
      );
    } finally {
      setBusyCrypto(false);
    }
  };

  const handleTestTamperedSignature = async () => {
    if (!activeKeyId || !selectedDeviceId) return;
    setCryptoError(null);
    setBusyCrypto(true);
    try {
      const registry = registryRef.current!;
      const challenge = registry.issueChallenge({
        customerId,
        deviceId: selectedDeviceId,
        keyId: activeKeyId,
      });
      const validSig = await signChallengeWithStoredKey(
        activeKeyId,
        challenge.canonicalPayload,
      );
      const tamperedSig = tamperBase64Signature(validSig);
      let finalResult = await registry.verifySignature({
        keyId: activeKeyId,
        challengeId: challenge.challengeId,
        payloadToVerify: challenge.canonicalPayload,
        signatureBase64: tamperedSig,
      });

      try {
        const derTampered = p1363ToDerBase64(tamperedSig);
        const serverRes = await verifyDeviceSignatureRemote({
          deviceId: selectedDeviceId,
          keyId: activeKeyId,
          challengeId: challenge.challengeId,
          challenge: challenge.canonicalPayload,
          derSignatureBase64: derTampered,
        });
        if (serverRes) {
          finalResult = serverRes;
        }
      } catch {
        // Keep local tampered rejection result
      }

      setActiveChallenge(challenge);
      setLastSignatureBase64(tamperedSig);
      setVerificationResult(finalResult);
      onSignatureVerified(selectedDeviceId, finalResult);
    } finally {
      setBusyCrypto(false);
    }
  };

  const handleTestReplayRejection = async () => {
    if (!activeChallenge || !lastSignatureBase64 || !activeKeyId || !selectedDeviceId) {
      return;
    }
    setBusyCrypto(true);
    try {
      const res = await registryRef.current!.verifySignature({
        keyId: activeKeyId,
        challengeId: activeChallenge.challengeId,
        payloadToVerify: activeChallenge.canonicalPayload,
        signatureBase64: lastSignatureBase64,
      });
      setVerificationResult(res);
      onSignatureVerified(selectedDeviceId, res);
    } finally {
      setBusyCrypto(false);
    }
  };

  const activeKeyMeta = keys.find((k) => k.keyId === activeKeyId) ?? null;

  return (
    <div className="space-y-6">
      {/* Permitted Browser Metadata & Device Registration */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Laptop className="h-4 w-4 text-rp-primary" />
              <span>Device Intelligence &amp; Permitted Metadata</span>
            </CardTitle>
            <CardDescription>
              Collects non-invasive browser posture for {customerName}. Browser reference is distinct from cryptographic identity.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleRegisterCurrentDevice()}
              disabled={collectingMeta}
            >
              {collectingMeta ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PlusCircle className="h-3.5 w-3.5" />
              )}
              <span>Register Current Device</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onSimulateNewDeviceScenario}
            >
              <AlertTriangle className="h-3.5 w-3.5 text-rp-warning" />
              <span>Simulate New Foreign Device</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {liveMetadata ? (
            <div className="grid gap-3 rounded-lg border border-rp-border bg-rp-sidebar/60 p-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <span className="text-rp-text-muted">Device Reference</span>
                <p className="mt-0.5 font-mono text-rp-primary">
                  {liveMetadata.deviceReference}
                </p>
              </div>
              <div>
                <span className="text-rp-text-muted">Platform</span>
                <p className="mt-0.5 text-rp-text">{liveMetadata.platformSummary}</p>
              </div>
              <div>
                <span className="text-rp-text-muted">Browser</span>
                <p className="mt-0.5 text-rp-text">{liveMetadata.browserFamily}</p>
              </div>
              <div>
                <span className="text-rp-text-muted">Timezone</span>
                <p className="mt-0.5 text-rp-text">{liveMetadata.timezone}</p>
              </div>
              <div>
                <span className="text-rp-text-muted">Viewport / Locale</span>
                <p className="mt-0.5 text-rp-text">
                  {liveMetadata.viewportClass} · {liveMetadata.language}
                </p>
              </div>
              <div>
                <span className="text-rp-text-muted">Secure Context</span>
                <p className="mt-0.5 text-rp-text">
                  {liveMetadata.isSecureContext ? "Yes (HTTPS/local)" : "No"}
                </p>
              </div>
            </div>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Device ID &amp; Ref</TableHead>
                <TableHead>Posture</TableHead>
                <TableHead>Timezone</TableHead>
                <TableHead>Trust Level</TableHead>
                <TableHead>Cryptographic Key</TableHead>
                <TableHead>Unusual Indicators</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {devices.map((dev) => {
                const trustMeta = TRUST_BADGE_META[dev.trustLevel];
                return (
                  <TableRow key={dev.deviceId}>
                    <TableCell className="text-xs">
                      <p className="font-semibold text-rp-text">{dev.deviceId}</p>
                      <p className="font-mono text-[11px] text-rp-text-muted">
                        {dev.deviceReference}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs text-rp-text-secondary">
                      <p className="text-rp-text">{dev.platformSummary}</p>
                      <p>{dev.browserFamily}</p>
                    </TableCell>
                    <TableCell className="text-xs text-rp-text-secondary">
                      {dev.timezone}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={trustMeta.variant}>
                          {trustMeta.label}
                        </Badge>
                        {dev.isNewDevice ? (
                          <Badge variant="info">New</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-rp-text-secondary">
                      {dev.cryptographicKeyId ?? "Unbound"}
                    </TableCell>
                    <TableCell className="text-xs text-rp-text-secondary">
                      {dev.unusualReasons.length > 0 ? (
                        <ul className="space-y-1 text-amber-200">
                          {dev.unusualReasons.map((r) => (
                            <li key={r}>• {r}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-rp-success">None observed</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {/* Device Activity History */}
          <div className="rounded-lg border border-rp-border bg-rp-sidebar/50 p-3">
            <p className="mb-2 text-xs font-medium text-rp-text">
              Device Activity History
            </p>
            <ul className="space-y-1.5 text-xs text-rp-text-secondary">
              {devices
                .flatMap((d) => d.activityHistory)
                .slice(0, 6)
                .map((evt) => (
                  <li
                    key={evt.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-rp-border/60 bg-rp-card/60 px-2.5 py-1.5"
                  >
                    <span className="flex items-center gap-2">
                      <Badge variant={evt.flagged ? "warning" : "neutral"}>
                        {evt.action}
                      </Badge>
                      <span className="text-rp-text">{evt.detail}</span>
                    </span>
                    <span className="font-mono text-[11px] text-rp-text-muted">
                      {new Date(evt.timestamp).toLocaleTimeString()}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Real Web Crypto ECDSA P-256 Digital Signatures */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-rp-primary" />
              <span>Cryptographic Device Identity &amp; ECDSA P-256 Signatures</span>
            </CardTitle>
            <CardDescription>
              Real Web Crypto API (ECDSA P-256 + SHA-256). Private keys are non-extractable and remain strictly on this client device.
            </CardDescription>
          </div>
          {verificationResult?.verificationMode === "server_verified" ? (
            <Badge variant="success">Server Verified (ECDSA P-256)</Badge>
          ) : (
            <SyntheticDataBadge label="Local Challenge Verifier Mode" />
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 rounded-lg border border-rp-border bg-rp-sidebar/60 p-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="sig-device-select"
                className="mb-1 block text-xs text-rp-text-secondary"
              >
                Target Registered Device
              </label>
              <select
                id="sig-device-select"
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceIdState(e.target.value)}
                className="h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-3 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
              >
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.deviceId} ({d.platformSummary})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sig-key-select"
                className="mb-1 block text-xs text-rp-text-secondary"
              >
                Registered Public Key Handle
              </label>
              <select
                id="sig-key-select"
                value={activeKeyId}
                onChange={(e) => setActiveKeyId(e.target.value)}
                className="h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-3 text-xs text-rp-text focus:border-rp-primary focus:outline-none"
              >
                <option value="">-- No Key Selected --</option>
                {keys.map((k) => (
                  <option key={k.keyId} value={k.keyId}>
                    {k.keyId} ({k.storageBackend})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <Button
                type="button"
                className="w-full"
                size="sm"
                onClick={() => void handleGenerateKeyPair()}
                disabled={busyCrypto}
              >
                {busyCrypto ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>Generate ECDSA P-256 Key Pair</span>
              </Button>
            </div>
          </div>

          {activeKeyMeta ? (
            <div className="rounded-lg border border-rp-success/30 bg-rp-success/5 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-rp-text">
                  Public Key Registered: {activeKeyMeta.keyId}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="success">
                    Private Key Extractable: {String(activeKeyMeta.privateKeyExtractable)}
                  </Badge>
                  <Badge variant="info">
                    Key Handle Store: {activeKeyMeta.storageBackend}
                  </Badge>
                </div>
              </div>
              <p className="mt-2 break-all font-mono text-[11px] text-rp-text-secondary">
                Public Key SHA-256 Fingerprint: {activeKeyMeta.publicKeyFingerprintSha256}
              </p>
              <p className="mt-1 break-all font-mono text-[11px] text-rp-text-muted">
                SPKI Public Key (Base64): {activeKeyMeta.publicKeySpkiBase64}
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleIssueAndSignChallenge()}
              disabled={busyCrypto || !activeKeyId}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Request Challenge, Sign &amp; Verify</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleTestTamperedSignature()}
              disabled={busyCrypto || !activeKeyId}
            >
              <ShieldAlert className="h-3.5 w-3.5 text-rp-warning" />
              <span>Test Tampered Signature Rejection</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleTestReplayRejection()}
              disabled={busyCrypto || !activeChallenge || !lastSignatureBase64}
            >
              <XCircle className="h-3.5 w-3.5 text-rp-critical" />
              <span>Test Replay Rejection</span>
            </Button>
          </div>

          {cryptoError ? (
            <p className="text-xs text-rp-critical">{cryptoError}</p>
          ) : null}

          {activeChallenge && verificationResult ? (
            <div
              className={`rounded-lg border p-4 text-xs ${
                verificationResult.verified
                  ? "border-rp-success/40 bg-rp-success/10"
                  : "border-rp-critical/40 bg-rp-critical/10"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold text-rp-text">
                  {verificationResult.verified ? (
                    <CheckCircle2 className="h-4 w-4 text-rp-success" />
                  ) : (
                    <XCircle className="h-4 w-4 text-rp-critical" />
                  )}
                  <span>
                    {verificationResult.verified
                      ? verificationResult.verificationMode === "server_verified"
                        ? "ECDSA SHA-256 Verified by Backend"
                        : "ECDSA SHA-256 Signature Verified (Local Adapter)"
                      : "Signature Rejected"}
                  </span>
                </span>
                <Badge
                  variant={verificationResult.verified ? "success" : "critical"}
                >
                  {verificationResult.algorithm}
                </Badge>
              </div>
              {verificationResult.rejectionReason ? (
                <p className="mt-2 font-medium text-red-200">
                  Rejection Reason: {verificationResult.rejectionReason}
                </p>
              ) : null}
              <p className="mt-2 break-all font-mono text-[11px] text-rp-text-secondary">
                Challenge ID: {activeChallenge.challengeId} · Nonce:{" "}
                {activeChallenge.nonce}
              </p>
              <p className="mt-1 break-all font-mono text-[11px] text-rp-text-muted">
                Signature (Base64): {lastSignatureBase64}
              </p>
              <p className="mt-2 text-rp-text-secondary">
                <strong>Security Scope:</strong> {verificationResult.assuranceNote}
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
