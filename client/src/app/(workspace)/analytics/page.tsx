"use client";

import * as React from "react";
import { LoadingState } from "@/components/shared/LoadingState";
import { ModelAnalyticsWorkspace } from "@/features/analytics";

export default function AnalyticsPage() {
  return (
    <React.Suspense
      fallback={<LoadingState title="Loading Model Analytics..." />}
    >
      <ModelAnalyticsWorkspace />
    </React.Suspense>
  );
}
