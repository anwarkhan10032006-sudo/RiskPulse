/**
 * Centralised frontend runtime environment configuration.
 * All backend URLs and feature flags must be read through this module.
 */
export const env = {
  apiBaseUrl: (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, ""),
  wsUrl: (process.env.NEXT_PUBLIC_WS_URL ?? "").replace(/\/+$/, ""),
  enableDemoData: process.env.NEXT_PUBLIC_ENABLE_DEMO_DATA !== "false",
} as const;

export function hasConfiguredBackend(): boolean {
  return env.apiBaseUrl.length > 0;
}
