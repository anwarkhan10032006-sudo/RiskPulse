import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Unable to load section",
  message = "An unexpected error occurred while communicating with the backend.",
  onRetry,
}: ErrorStateProps) {
  return (
    <Card className="border-rp-critical/40">
      <CardContent className="flex flex-col items-center justify-center py-10 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-rp-critical/30 bg-rp-critical/10 text-rp-critical">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm font-semibold text-rp-text">{title}</p>
        <p className="mt-1 max-w-md text-xs text-rp-text-secondary">{message}</p>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
            Try Again
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
