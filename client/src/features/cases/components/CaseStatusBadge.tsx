import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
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

export function CaseStatusBadge({
  status,
  className,
}: {
  status: CaseWorkflowStatus;
  className?: string;
}) {
  const meta = CASE_STATUS_META[status];
  return (
    <Badge variant={meta.variant} className={cn("whitespace-nowrap", className)}>
      {meta.label}
    </Badge>
  );
}
