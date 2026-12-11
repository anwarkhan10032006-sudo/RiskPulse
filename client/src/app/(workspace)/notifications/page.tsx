"use client";

import * as React from "react";
import { LoadingState } from "@/components/shared/LoadingState";
import { AlertsWorkspace } from "@/features/alerts";

export default function NotificationsPage() {
  return (
    <React.Suspense fallback={<LoadingState title="Loading Alerts..." />}>
      <AlertsWorkspace />
    </React.Suspense>
  );
}
