import type { PermittedDeviceMetadata } from "@/features/customer-intelligence/types";
import { computeStringSha256Hex } from "@/features/customer-intelligence/utils/sha256";

const DEVICE_REF_STORAGE_KEY = "riskpulse_ci_device_seed";

function detectBrowserFamily(ua: string): string {
  if (ua.includes("Edg/")) return "Microsoft Edge";
  if (ua.includes("Chrome/") && !ua.includes("Edg/")) return "Google Chrome";
  if (ua.includes("Firefox/")) return "Mozilla Firefox";
  if (ua.includes("Safari/") && !ua.includes("Chrome/")) return "Apple Safari";
  return "Standard Browser";
}

function detectPlatformFamily(ua: string): string {
  if (ua.includes("Mac OS X") || ua.includes("Macintosh")) return "macOS Desktop";
  if (ua.includes("Windows")) return "Windows Desktop";
  if (ua.includes("Android")) return "Android Mobile";
  if (ua.includes("iPhone") || ua.includes("iPad")) return "Apple iOS";
  if (ua.includes("Linux")) return "Linux";
  return "Unknown Platform";
}

function detectViewportClass(width: number): "mobile" | "tablet" | "desktop" {
  if (width < 640) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

function bucketConcurrency(cores: number): "low" | "standard" | "high" {
  if (cores <= 2) return "low";
  if (cores <= 8) return "standard";
  return "high";
}

function getOrCreateDeviceSeed(): string {
  if (typeof window === "undefined") return "ssr-device-seed";
  try {
    const existing = window.localStorage.getItem(DEVICE_REF_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof window.crypto?.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_REF_STORAGE_KEY, generated);
    return generated;
  } catch {
    return "ephemeral-session-seed";
  }
}

/**
 * Collects strictly permitted, non-invasive device metadata.
 * Never collects canvas/WebGL/audio invasive fingerprints or invasive hardware IDs.
 * Browser metadata is NOT cryptographic device identity.
 */
export async function collectPermittedDeviceMetadata(): Promise<PermittedDeviceMetadata> {
  if (typeof window === "undefined") {
    return {
      deviceReference: "devref_ssr_pending",
      platformSummary: "Server Render",
      browserFamily: "Pending Client",
      viewportClass: "desktop",
      timezone: "UTC",
      language: "en",
      concurrencyBucket: "standard",
      isSecureContext: false,
      collectedAt: new Date().toISOString(),
    };
  }

  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const browserFamily = detectBrowserFamily(ua);
  const platformSummary = detectPlatformFamily(ua);
  const viewportClass = detectViewportClass(window.innerWidth);
  const timezone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const language =
    (typeof navigator !== "undefined" && navigator.language) || "en";
  const concurrencyBucket = bucketConcurrency(
    typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4,
  );
  const seed = getOrCreateDeviceSeed();

  let refSuffix = seed.replace(/-/g, "").slice(0, 12);
  if (typeof window.crypto?.subtle !== "undefined") {
    const digest = await computeStringSha256Hex(
      `${seed}|${platformSummary}|${browserFamily}`,
    );
    refSuffix = digest.slice(0, 12);
  }

  return {
    deviceReference: `devref_${refSuffix}`,
    platformSummary,
    browserFamily,
    viewportClass,
    timezone,
    language,
    concurrencyBucket,
    isSecureContext: Boolean(window.isSecureContext),
    collectedAt: new Date().toISOString(),
  };
}
