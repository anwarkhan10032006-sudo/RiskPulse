"use client";

import * as React from "react";

const emptySubscribe = () => () => {};

/**
 * Hydration-safe hook that returns false during SSR and true on the client.
 */
export function useIsClient(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}
