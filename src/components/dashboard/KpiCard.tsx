import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  label: string;
  value: string | number;
  sublabel: string;
  icon: LucideIcon;
  tone?: "default" | "success" | "warning" | "critical";
}

const TONE_CLASSES: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  default: "bg-rp-primary/15 text-rp-primary",
  success: "bg-rp-success/15 text-rp-success",
  warning: "bg-rp-warning/15 text-rp-warning",
  critical: "bg-rp-critical/15 text-rp-critical",
};

export function KpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "default",
}: KpiCardProps) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-rp-text-secondary">{label}</p>
            <p className="text-2xl font-semibold tracking-tight text-rp-text">
              {value}
            </p>
          </div>
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rp-border/70",
              TONE_CLASSES[tone],
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>
        <p className="mt-3 text-xs text-rp-text-muted">{sublabel}</p>
      </CardContent>
    </Card>
  );
}
