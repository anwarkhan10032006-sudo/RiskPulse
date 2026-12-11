import { Badge } from "@/components/ui/badge";
import type { CaseWorkflowStatus } from "@/features/fraud-intelligence/types";

const CASE_STATUS_META: Record<
  CaseWorkflowStatus,
  {
    label: string;
    variant: "info" | "warning" | "critical" | "success" | "neutral";
  }
> = {
  open: { label: "Open", variant: "info" },
  in_progress: { label: "In Progress", variant: "warning" },
  escalated: { label: "Escalated", variant: "critical" },
  closed_cleared: { label: "Closed (Cleared)", variant: "success" },
  closed_confirmed: { label: "Closed (Confirmed)", variant: "neutral" },
};

export function CaseStatusBadge({ status }: { status: CaseWorkflowStatus }) {
  const meta = CASE_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
