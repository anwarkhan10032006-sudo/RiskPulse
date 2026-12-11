/**
 * Centralised frontend runtime environment configuration.
 * All backend URLs and feature flags must be read through this module.
 */
const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(
  /\/+$/,
  "",
);

const explicitWsUrl = (process.env.NEXT_PUBLIC_WS_URL ?? "").replace(/\/+$/, "");

function deriveWsOrigin(restBase: string): string {
  if (!restBase) return "";
  try {
    return new URL(restBase).origin;
  } catch {
    return "";
  }
}

export const env = {
  apiBaseUrl,
  wsUrl: explicitWsUrl || deriveWsOrigin(apiBaseUrl),
  enableDemoData: process.env.NEXT_PUBLIC_ENABLE_DEMO_DATA !== "false",
} as const;

export function hasConfiguredBackend(): boolean {
  return env.apiBaseUrl.length > 0;
}
