import { Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface LoadingStateProps {
  title?: string;
  description?: string;
}

export function LoadingState({
  title = "Loading RiskPulse data...",
  description = "Fetching the latest monitoring telemetry.",
}: LoadingStateProps) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-12 text-center">
        <Loader2 className="mb-3 h-7 w-7 animate-spin text-rp-primary" />
        <p className="text-sm font-medium text-rp-text">{title}</p>
        <p className="mt-1 text-xs text-rp-text-secondary">{description}</p>
      </CardContent>
    </Card>
  );
}
