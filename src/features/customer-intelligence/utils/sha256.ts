function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Computes a real SHA-256 hex digest using the Web Crypto API.
 */
export async function computeBytesSha256Hex(
  data: ArrayBuffer | Uint8Array,
): Promise<string> {
  if (typeof globalThis.crypto?.subtle === "undefined") {
    throw new Error(
      "Web Crypto SubtleCrypto is unavailable in this environment.",
    );
  }

  const normalized =
    data instanceof Uint8Array
      ? new Uint8Array(data).buffer
      : data;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", normalized);
  return toHex(digest);
}

export async function computeStringSha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  return computeBytesSha256Hex(encoded);
}

export async function computeFileSha256Hex(file: Blob): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  return computeBytesSha256Hex(arrayBuffer);
}
