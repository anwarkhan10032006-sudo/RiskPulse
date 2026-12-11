"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Network,
  ShieldAlert,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RiskBadge } from "@/components/shared/RiskBadge";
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
import type {
  AccountTakeoverAssessment,
  BehaviouralBaselineSummary,
  DeviceRecord,
} from "@/features/customer-intelligence/types";

interface BehaviouralAndAtoPanelProps {
  customerId: string;
  customerName: string;
  behaviourSummary: BehaviouralBaselineSummary;
  atoAssessment: AccountTakeoverAssessment;
  devices: DeviceRecord[];
  canInvestigate: boolean;
  onSimulateDriftBurst: () => void;
}

const CLASSIFICATION_META: Record<
  AccountTakeoverAssessment["classification"],
  { label: string; variant: "success" | "info" | "warning" | "critical" }
> = {
  normal: { label: "Normal Session Posture", variant: "success" },
  single_signal_informational: {
    label: "Single Signal Only (Not ATO)",
    variant: "info",
  },
  elevated_review: { label: "Elevated Multi-Signal Review", variant: "warning" },
  possible_account_takeover: {
    label: "Possible Account Takeover Indicators",
    variant: "critical",
  },
};

export function BehaviouralAndAtoPanel({
  customerId,
  customerName,
  behaviourSummary,
  atoAssessment,
  devices,
  canInvestigate,
  onSimulateDriftBurst,
}: BehaviouralAndAtoPanelProps) {
  const chartData = [
    {
      metric: "Form Time (s)",
      Baseline: behaviourSummary.baselineAvgFormSeconds,
      Current: behaviourSummary.currentFormSeconds,
    },
    {
      metric: "24h Sessions",
      Baseline: behaviourSummary.baselineSessionFrequency24h,
      Current: behaviourSummary.currentSessionFrequency24h,
    },
    {
      metric: "Profile Edits",
      Baseline: behaviourSummary.baselineProfileModsPerSession,
      Current: behaviourSummary.currentProfileModsInSession,
    },
  ];

  const atoMeta = CLASSIFICATION_META[atoAssessment.classification];

  return (
    <div className="space-y-6">
      {/* Multi-Signal Account Takeover Assessment */}
      <Card
        className={
          atoAssessment.requiresEscalation
            ? "border-rp-critical/45"
            : "border-rp-border"
        }
      >
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-rp-primary" />
              <span>Account Takeover (ATO) Multi-Signal Correlation</span>
            </CardTitle>
            <CardDescription>
              Combines device trust, cryptographic signature posture, login activity, profile edits, behavioural drift, and biometric results for {customerName}.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={atoMeta.variant}>{atoMeta.label}</Badge>
            <RiskBadge
              level={atoAssessment.corroboratedRiskLevel}
              score={atoAssessment.riskScore}
            />
            {canInvestigate ? (
              <Button asChild size="sm" variant="secondary">
                <Link
                  href={`/fraud-intelligence?customerId=${encodeURIComponent(customerId)}`}
                >
                  <Network className="h-3.5 w-3.5" />
                  <span>Open in Fraud Investigation (P4)</span>
                </Link>
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-rp-border bg-rp-sidebar/70 p-3 text-xs text-rp-text-secondary">
            <strong className="text-rp-text">Correlation Policy:</strong>{" "}
            {atoAssessment.policyNote} (Active independent signal categories:{" "}
            <strong className="text-rp-text">
              {atoAssessment.independentCategoryCount}
            </strong>
            )
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {atoAssessment.evidenceItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-lg border p-3 text-xs ${
                  item.active
                    ? "border-rp-warning/45 bg-rp-warning/10"
                    : "border-rp-border bg-rp-sidebar/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-rp-text">
                    {item.active ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-rp-warning" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-rp-success" />
                    )}
                    <span>{item.label}</span>
                  </span>
                  <Badge variant={item.active ? "warning" : "neutral"}>
                    {item.active ? `Active (+${item.weight})` : "Clear"}
                  </Badge>
                </div>
                <p className="mt-1.5 text-rp-text-secondary">
                  {item.evidenceDetail}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-rp-border bg-rp-sidebar/50 p-3 text-xs">
            <p className="mb-1.5 font-medium text-rp-text">
              Known &amp; Newly Observed Devices ({devices.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {devices.map((d) => (
                <Badge
                  key={d.deviceId}
                  variant={
                    d.trustLevel === "anomalous"
                      ? "warning"
                      : d.trustLevel === "cryptographic_bound"
                        ? "success"
                        : "info"
                  }
                >
                  {d.deviceId} · {d.trustLevel}
                </Badge>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Behavioural Baseline vs Current Session & Privacy-Safe Timeline */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-rp-primary" />
                <span>Behavioural Baseline vs. Current Session</span>
              </CardTitle>
              <CardDescription>
                Structural interaction telemetry only (zero keystrokes, passwords, or private text collected)
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onSimulateDriftBurst}
            >
              <Zap className="h-3.5 w-3.5 text-rp-warning" />
              <span>Simulate Rapid Drift Burst</span>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#26354B" />
                  <XAxis
                    dataKey="metric"
                    stroke="#94A3B8"
                    fontSize={11}
                  />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#172338",
                      borderColor: "#26354B",
                      color: "#F1F5F9",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="Baseline" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Current" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {behaviourSummary.anomalyIndicators.length > 0 ? (
              <div className="space-y-2">
                {behaviourSummary.anomalyIndicators.map((ind) => (
                  <div
                    key={ind.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-rp-warning/40 bg-rp-warning/10 p-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-rp-text">{ind.label}</p>
                      <p className="text-rp-text-secondary">
                        {ind.description}
                      </p>
                    </div>
                    <RiskBadge level={ind.severity} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-rp-success">
                No behavioural baseline drift detected in current session.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Sanitized Behavioural Activity Timeline
              </CardTitle>
              <CardDescription>
                Real-time interaction events recorded in this session
              </CardDescription>
            </div>
            <SyntheticDataBadge label="Sanitized Metadata" />
          </CardHeader>
          <CardContent>
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {behaviourSummary.timeline.map((evt) => (
                <div
                  key={evt.id}
                  className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="info">{evt.eventType}</Badge>
                    <span className="font-mono text-[11px] text-rp-text-muted">
                      {new Date(evt.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="mt-1 text-rp-text">
                    Section: <span className="font-medium">{evt.targetSection}</span>
                    {typeof evt.durationMs === "number"
                      ? ` · Duration ${(evt.durationMs / 1000).toFixed(1)}s`
                      : ""}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
