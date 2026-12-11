"use client";

import * as React from "react";
import {
  Download,
  FileCheck2,
  Lock,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
} from "lucide-react";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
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
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/services/api/client";

interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress?: string | null;
  details?: Record<string, unknown> | null;
  createdAt: string;
  user?: { id: string; name: string; email: string; role: string } | null;
}

interface RetentionPolicyItem {
  id: string;
  category: string;
  retentionDays: number;
  description: string;
  updatedAt: string;
}

interface GovernanceHistoryDto {
  riskAssessments: Array<{
    id: string;
    customerExternalId: string;
    customerName: string;
    riskScore: number;
    riskLevel: string;
    modelUsed: string;
    modelVersion: string;
    evaluationDurationMs: number | null;
    createdAt: string;
  }>;
  profileChanges: Array<{
    customerExternalId: string;
    customerName: string;
    lastProfileChangeAt: string;
    city: string | null;
    country: string | null;
  }>;
  caseApprovals: Array<{
    caseNumber: string;
    customerName: string;
    reviewStatus: string | null;
    reviewNotes: string | null;
    reviewedBy: string;
    reviewedAt: string;
  }>;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function AuditCompliancePage() {
  const { user } = useAuth();
  const [logs, setLogs] = React.useState<AuditLogEntry[]>([]);
  const [actionTypes, setActionTypes] = React.useState<string[]>([]);
  const [storageNote, setStorageNote] = React.useState("");
  const [history, setHistory] = React.useState<GovernanceHistoryDto | null>(
    null,
  );
  const [policies, setPolicies] = React.useState<RetentionPolicyItem[]>([]);
  const [actionFilter, setActionFilter] = React.useState("");
  const canAccess = user.role === "Admin" || user.role === "Investigator";
  const [loading, setLoading] = React.useState(canAccess);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  React.useEffect(() => {
    if (!canAccess) return;
    let active = true;
    void Promise.all([
      apiClient.get<{
        items: AuditLogEntry[];
        actionTypes: string[];
        storageNote: string;
      }>("/audit/logs", {
        params: { action: actionFilter.trim() || undefined, limit: 50 },
      }),
      apiClient.get<GovernanceHistoryDto>("/audit/history"),
      apiClient.get<{ policies: RetentionPolicyItem[] }>("/audit/retention"),
    ])
      .then(([logRes, histRes, retRes]) => {
        if (!active) return;
        setLogs(logRes.data.items);
        setActionTypes(logRes.data.actionTypes);
        setStorageNote(logRes.data.storageNote);
        setHistory(histRes.data);
        setPolicies(retRes.data.policies);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load audit trail.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canAccess, actionFilter, refreshTick]);

  const handleUpdateRetention = async (category: string, days: number) => {
    setNotice(null);
    try {
      const res = await apiClient.patch<{ policy: RetentionPolicyItem }>(
        `/audit/retention/${encodeURIComponent(category)}`,
        { retentionDays: days },
      );
      setPolicies((prev) =>
        prev.map((p) => (p.category === category ? res.data.policy : p)),
      );
      setNotice(`Retention policy for ${category} updated to ${days} days.`);
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Failed to update retention policy.",
      );
    }
  };

  const handleExport = async (format: "json" | "csv") => {
    const res = await apiClient.get<{
      filename: string;
      content: string;
      mimeType: string;
    }>("/audit/export", { params: { format } });
    triggerDownload(res.data.filename, res.data.content, res.data.mimeType);
    setNotice(`Exported compliance report: ${res.data.filename}`);
  };

  if (!canAccess) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Audit, Compliance & Governance"
          description="Restricted server-side audit logs and retention governance."
          badge={<Badge variant="warning">Restricted to Investigator &amp; Admin</Badge>}
        />
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="mb-3 h-8 w-8 text-rp-warning" />
            <p className="text-sm font-semibold text-rp-text">
              Audit &amp; Governance Access Requires Investigator or Admin Role
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return <LoadingState title="Loading Server-Side Audit & Governance Records..." />;
  }

  if (error) {
    return (
      <ErrorState
        message={error}
        onRetry={() => {
          setLoading(true);
          setRefreshTick((t) => t + 1);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit, Compliance & Governance"
        description="Server-side audit logs, risk/profile/case approval histories, retention policies, and RBAC compliance exports."
        badge={<Badge variant="default">RBAC Governed</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleExport("json")}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleExport("csv")}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setLoading(true);
                setRefreshTick((t) => t + 1);
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        }
      />

      {storageNote ? (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
            <span>{storageNote}</span>
          </div>
          {notice ? <Badge variant="success">{notice}</Badge> : null}
        </div>
      ) : null}

      {/* Audit Log Explorer */}
      <Card>
        <CardHeader className="border-b border-rp-border pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Scale className="h-4 w-4 text-rp-primary" />
                <span>Server-Side Audit Events ({logs.length})</span>
              </CardTitle>
              <CardDescription>
                Captures investigator actions, alert decisions, case reviews, rule
                edits, and compliance exports
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-56">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-rp-text-muted" />
                <Input
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  placeholder="Filter action (e.g. CASE_)"
                  className="pl-8 text-xs"
                />
              </div>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                aria-label="Select audit action"
                className="h-8 rounded-md border border-rp-border bg-rp-sidebar px-2 text-xs text-rp-text"
              >
                <option value="">All Actions</option>
                {actionTypes.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4 text-xs">
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-rp-border text-[11px] uppercase text-rp-text-secondary">
                  <th className="pb-2 pr-3">Action</th>
                  <th className="pb-2 pr-3">Entity</th>
                  <th className="pb-2 pr-3">Actor &amp; Role</th>
                  <th className="pb-2 pr-3">Details</th>
                  <th className="pb-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rp-border/60">
                {logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2 pr-3 font-mono font-medium text-rp-primary">
                      {entry.action}
                    </td>
                    <td className="py-2 pr-3">
                      {entry.entityType} ({entry.entityId.slice(0, 12)})
                    </td>
                    <td className="py-2 pr-3">
                      {entry.user
                        ? `${entry.user.name} (${entry.user.role})`
                        : "System"}
                    </td>
                    <td className="max-w-xs truncate py-2 pr-3 font-mono text-[11px] text-rp-text-secondary">
                      {entry.details ? JSON.stringify(entry.details) : "-"}
                    </td>
                    <td className="py-2 text-rp-text-muted">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Risk History, Profile Changes & Case Approvals + Retention Governance */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <FileCheck2 className="h-4 w-4 text-rp-primary" />
              <span>Risk Score, Profile &amp; Case Approval History</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <p className="font-semibold uppercase tracking-wider text-[11px] text-rp-text-secondary">
              Recent Risk Assessments ({history?.riskAssessments.length ?? 0})
            </p>
            <div className="max-h-44 space-y-1.5 overflow-y-auto">
              {(history?.riskAssessments ?? []).slice(0, 8).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded border border-rp-border bg-rp-sidebar/60 px-2.5 py-1.5"
                >
                  <span>
                    {r.customerName} ({r.customerExternalId})
                  </span>
                  <Badge
                    variant={
                      r.riskScore >= 80
                        ? "critical"
                        : r.riskScore >= 60
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {Math.round(r.riskScore)}/100 · v{r.modelVersion}
                  </Badge>
                </div>
              ))}
            </div>

            <p className="pt-2 font-semibold uppercase tracking-wider text-[11px] text-rp-text-secondary">
              Supervisor Case Approvals ({history?.caseApprovals.length ?? 0})
            </p>
            {(history?.caseApprovals ?? []).length === 0 ? (
              <p className="text-rp-text-secondary">
                No supervisor sign-offs recorded yet.
              </p>
            ) : (
              history!.caseApprovals.map((c) => (
                <div
                  key={`${c.caseNumber}-${c.reviewedAt}`}
                  className="rounded border border-rp-border bg-rp-sidebar/60 px-2.5 py-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-rp-text">
                      {c.caseNumber}
                    </span>
                    <Badge
                      variant={
                        c.reviewStatus === "APPROVED" ? "success" : "warning"
                      }
                    >
                      {c.reviewStatus}
                    </Badge>
                  </div>
                  <p className="mt-1 text-rp-text-secondary">
                    Reviewed by {c.reviewedBy}: {c.reviewNotes}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Data Retention Policies &amp; Access Controls
            </CardTitle>
            <CardDescription>
              Configured retention windows (Admin editable) &amp; privacy safeguards
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {policies.map((pol) => (
              <div
                key={pol.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rp-border bg-rp-sidebar/60 p-3"
              >
                <div className="max-w-sm">
                  <p className="font-mono font-semibold text-rp-text">
                    {pol.category}
                  </p>
                  <p className="text-rp-text-secondary">{pol.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="info">{pol.retentionDays} days</Badge>
                  {user.role === "Admin" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() =>
                        void handleUpdateRetention(
                          pol.category,
                          pol.retentionDays === 365 ? 730 : 365,
                        )
                      }
                    >
                      Toggle 365/730d
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
