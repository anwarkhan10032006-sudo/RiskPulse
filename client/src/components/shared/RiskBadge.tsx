import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { RiskLevel } from "@/types/risk";

const RISK_META: Record<
  RiskLevel,
  {
    label: string;
    shortLabel: string;
    variant: "success" | "info" | "warning" | "critical";
  }
> = {
  low: { label: "Low Risk", shortLabel: "Low", variant: "success" },
  medium: { label: "Medium Risk", shortLabel: "Medium", variant: "info" },
  high: { label: "High Risk", shortLabel: "High", variant: "warning" },
  critical: { label: "Critical Risk", shortLabel: "Critical", variant: "critical" },
};

interface RiskBadgeProps {
  level: RiskLevel;
  score?: number;
  compact?: boolean;
  className?: string;
}

export function RiskBadge({
  level,
  score,
  compact = false,
  className,
}: RiskBadgeProps) {
  const meta = RISK_META[level];
  return (
    <Badge
      variant={meta.variant}
      className={cn("whitespace-nowrap", className)}
    >
      <span>{compact ? meta.shortLabel : meta.label}</span>
      {score !== undefined ? <span className="font-semibold">({score})</span> : null}
    </Badge>
  );
}
