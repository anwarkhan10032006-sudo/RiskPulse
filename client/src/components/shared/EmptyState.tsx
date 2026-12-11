import * as React from "react";
import { Inbox } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface EmptyStateProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({
  title = "No records available",
  description = "There are currently no matching items to display.",
  action,
}: EmptyStateProps) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-12 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-rp-border bg-rp-sidebar text-rp-text-secondary">
          <Inbox className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-rp-text">{title}</p>
        <p className="mt-1 max-w-md text-xs text-rp-text-secondary">
          {description}
        </p>
        {action ? <div className="mt-4">{action}</div> : null}
      </CardContent>
    </Card>
  );
}
