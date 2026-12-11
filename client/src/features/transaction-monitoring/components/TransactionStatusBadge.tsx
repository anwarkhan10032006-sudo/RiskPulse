import { CheckCircle2, Clock, PauseCircle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { TransactionStatus } from "../types";

const STATUS_META: Record<
  TransactionStatus,
  {
    label: string;
    variant: "warning" | "info" | "critical" | "success";
    icon: typeof PauseCircle;
  }
> = {
  held: {
    label: "Held",
    variant: "warning",
    icon: PauseCircle,
  },
  pending: {
    label: "Pending",
    variant: "info",
    icon: Clock,
  },
  failed: {
    label: "Failed",
    variant: "critical",
    icon: XCircle,
  },
  completed: {
    label: "Completed",
    variant: "success",
    icon: CheckCircle2,
  },
};

export function TransactionStatusBadge({
  status,
}: {
  status: TransactionStatus;
}) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  return (
    <Badge variant={meta.variant} className="gap-1">
      <Icon className="h-3 w-3" />
      <span>{meta.label}</span>
    </Badge>
  );
}
