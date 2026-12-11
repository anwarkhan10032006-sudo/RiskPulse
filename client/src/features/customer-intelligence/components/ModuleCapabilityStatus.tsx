"use client";

import * as React from "react";
import { Camera, Database, KeyRound, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { detectBrowserCapabilities } from "@/features/customer-intelligence/services/capabilities";
import type { BackendContractStatus } from "@/features/customer-intelligence/types";
import { useIsClient } from "@/hooks/useIsClient";

interface ModuleCapabilityStatusProps {
  backendStatus: BackendContractStatus;
}

export function ModuleCapabilityStatus({
  backendStatus,
}: ModuleCapabilityStatusProps) {
  const isClient = useIsClient();

  const capabilities = React.useMemo(
    () =>
      isClient
        ? detectBrowserCapabilities()
        : {
            checkedOnClient: false,
            isSecureContext: false,
            webCryptoAvailable: false,
            mediaDevicesAvailable: false,
            indexedDbAvailable: false,
          },
    [isClient],
  );

  const items = [
    {
      label: "Secure Context (HTTPS / localhost)",
      ok: capabilities.isSecureContext,
      icon: ShieldCheck,
      detail: capabilities.isSecureContext
        ? "Required context active for Web Crypto & camera APIs"
        : "Non-secure HTTP origin disables Web Crypto & camera access",
    },
    {
      label: "Web Crypto API (ECDSA P-256)",
      ok: capabilities.webCryptoAvailable,
      icon: KeyRound,
      detail: capabilities.webCryptoAvailable
        ? "SubtleCrypto ready for Phase 2 client-only keys"
        : "crypto.subtle unavailable in this browser/context",
    },
    {
      label: "MediaDevices Camera API",
      ok: capabilities.mediaDevicesAvailable,
      icon: Camera,
      detail: capabilities.mediaDevicesAvailable
        ? "getUserMedia surface present (no permission requested yet)"
        : "Camera API unavailable; Phase 3 will use manual fallback",
    },
    {
      label: "IndexedDB Key Handle Store",
      ok: capabilities.indexedDbAvailable,
      icon: Database,
      detail: capabilities.indexedDbAvailable
        ? "Available for non-extractable CryptoKey storage in Phase 2"
        : "IndexedDB unavailable in this browser profile",
    },
  ];

  const backendBadge =
    backendStatus === "live"
      ? { label: "Backend Live", variant: "success" as const }
      : backendStatus === "awaiting_contract"
        ? { label: "Awaiting Person 2 API Contract", variant: "warning" as const }
        : { label: "Isolated Synthetic Adapter", variant: "info" as const };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base">
            Client Security &amp; Integration Readiness
          </CardTitle>
          <CardDescription>
            Read-only Phase 1 browser surface probe (no camera prompts or keys generated yet)
          </CardDescription>
        </div>
        <Badge variant={backendBadge.variant}>{backendBadge.label}</Badge>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => {
            const Icon = item.icon;
            const statusVariant = !capabilities.checkedOnClient
              ? "neutral"
              : item.ok
                ? "success"
                : "warning";

            return (
              <div
                key={item.label}
                className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-rp-text">
                    <Icon className="h-3.5 w-3.5 text-rp-primary" />
                    <span>{item.label}</span>
                  </div>
                  <Badge variant={statusVariant}>
                    {!capabilities.checkedOnClient
                      ? "Checking"
                      : item.ok
                        ? "Ready"
                        : "Unavailable"}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-rp-text-secondary">
                  {capabilities.checkedOnClient
                    ? item.detail
                    : "Inspecting client browser APIs..."}
                </p>
              </div>
            );
          })}
        </div>

        {capabilities.checkedOnClient && !capabilities.isSecureContext ? (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-rp-warning/40 bg-rp-warning/10 p-3 text-xs text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rp-warning" />
            <span>
              Run RiskPulse on <code>localhost</code> or HTTPS before testing Phase 2
              Web Crypto signatures and Phase 3 camera verification.
            </span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
