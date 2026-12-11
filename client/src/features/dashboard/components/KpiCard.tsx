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
  default: "bg-indigo-50 text-indigo-600 border-indigo-100",
  success: "bg-emerald-50 text-emerald-600 border-emerald-100",
  warning: "bg-amber-50 text-amber-600 border-amber-100",
  critical: "bg-rose-50 text-rose-600 border-rose-100",
};

export function KpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "default",
}: KpiCardProps) {
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="text-2xl font-bold tracking-tight text-slate-900">
              {value}
            </p>
          </div>
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
              TONE_CLASSES[tone],
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">{sublabel}</p>
      </CardContent>
    </Card>
  );
}
