/**
 * Centralised frontend runtime environment configuration.
 * Supports NEXT_PUBLIC_API_URL / NEXT_PUBLIC_SOCKET_URL (with legacy aliases).
 */
const rawApiUrl =
  process.env.NEXT_PUBLIC_API_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://localhost:5000/api";

const apiBaseUrl = rawApiUrl.replace(/\/+$/, "");

const rawSocketUrl =
  process.env.NEXT_PUBLIC_SOCKET_URL ??
  process.env.NEXT_PUBLIC_WS_URL ??
  "";

const explicitWsUrl = rawSocketUrl.replace(/\/+$/, "");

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
  enableDemoData: process.env.NEXT_PUBLIC_ENABLE_DEMO_DATA === "true",
} as const;

export function hasConfiguredBackend(): boolean {
  return env.apiBaseUrl.length > 0;
}
