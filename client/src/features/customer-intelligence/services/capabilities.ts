import type { BrowserCapabilityReport } from "@/features/customer-intelligence/types";

/**
 * Inspects availability of client-side security and media APIs without requesting
 * permissions, opening streams, or generating cryptographic keys.
 */
export function detectBrowserCapabilities(): BrowserCapabilityReport {
  if (typeof window === "undefined") {
    return {
      checkedOnClient: false,
      isSecureContext: false,
      webCryptoAvailable: false,
      mediaDevicesAvailable: false,
      indexedDbAvailable: false,
      nativeFaceDetectorAvailable: false,
    };
  }

  return {
    checkedOnClient: true,
    isSecureContext: Boolean(window.isSecureContext),
    webCryptoAvailable: Boolean(
      typeof window.crypto !== "undefined" &&
        typeof window.crypto.subtle !== "undefined",
    ),
    mediaDevicesAvailable: Boolean(
      typeof navigator !== "undefined" &&
        typeof navigator.mediaDevices !== "undefined" &&
        typeof navigator.mediaDevices.getUserMedia === "function",
    ),
    indexedDbAvailable: Boolean(typeof window.indexedDB !== "undefined"),
    nativeFaceDetectorAvailable: "FaceDetector" in window,
  };
}
