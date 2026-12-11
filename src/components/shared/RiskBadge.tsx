import { Badge } from "@/components/ui/badge";
import type { RiskLevel } from "@/types/risk";

const RISK_META: Record<
  RiskLevel,
  { label: string; variant: "success" | "info" | "warning" | "critical" }
> = {
  low: { label: "Low Risk", variant: "success" },
  medium: { label: "Medium Risk", variant: "info" },
  high: { label: "High Risk", variant: "warning" },
  critical: { label: "Critical Risk", variant: "critical" },
};

interface RiskBadgeProps {
  level: RiskLevel;
  score?: number;
}

export function RiskBadge({ level, score }: RiskBadgeProps) {
  const meta = RISK_META[level];
  return (
    <Badge variant={meta.variant}>
      <span>{meta.label}</span>
      {score !== undefined ? <span className="font-semibold">({score})</span> : null}
    </Badge>
  );
}
