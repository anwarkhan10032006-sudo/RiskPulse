import { Badge } from "@/components/ui/badge";
import type { RiskIndicator } from "@/types/risk";

interface IndicatorListProps {
  indicators: RiskIndicator[];
  emptyText?: string;
}

export function IndicatorList({
  indicators,
  emptyText = "No risk indicators recorded.",
}: IndicatorListProps) {
  if (indicators.length === 0) {
    return <p className="text-xs text-rp-text-secondary">{emptyText}</p>;
  }

  return (
    <div className="space-y-2">
      {indicators.map((ind) => (
        <div
          key={ind.id}
          className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-rp-text">{ind.label}</span>
            <div className="flex items-center gap-1.5">
              <Badge variant="neutral" className="uppercase">
                {ind.category}
              </Badge>
              {ind.weight !== undefined ? (
                <Badge variant="info">
                  {Math.round(ind.weight * 100)}% weight
                </Badge>
              ) : null}
            </div>
          </div>
          <p className="mt-1 text-rp-text-secondary">{ind.description}</p>
        </div>
      ))}
    </div>
  );
}
