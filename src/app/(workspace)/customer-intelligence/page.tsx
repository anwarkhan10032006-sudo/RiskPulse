"use client";

import * as React from "react";
import { LoadingState } from "@/components/shared/LoadingState";
import { CustomerIntelligenceWorkspace } from "@/features/customer-intelligence";

export default function CustomerIntelligencePage() {
  return (
    <React.Suspense
      fallback={<LoadingState title="Loading Customer Intelligence..." />}
    >
      <CustomerIntelligenceWorkspace />
    </React.Suspense>
  );
}
