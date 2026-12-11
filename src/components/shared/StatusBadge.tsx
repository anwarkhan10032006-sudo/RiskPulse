import { Badge } from "@/components/ui/badge";
import type { AccountStatus, AlertStatus } from "@/types/risk";

type StatusValue = AccountStatus | AlertStatus;

const STATUS_META: Record<
  StatusValue,
  { label: string; variant: "success" | "warning" | "critical" | "info" | "neutral" }
> = {
  active: { label: "Active", variant: "success" },
  under_review: { label: "Under Review", variant: "warning" },
  restricted: { label: "Restricted", variant: "critical" },
  suspended: { label: "Suspended", variant: "critical" },
  unread: { label: "Unread", variant: "info" },
  acknowledged: { label: "Acknowledged", variant: "neutral" },
  investigating: { label: "Investigating", variant: "warning" },
  resolved: { label: "Resolved", variant: "success" },
};

export function StatusBadge({ status }: { status: StatusValue }) {
  const meta = STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
