import type {
  DigitalSignatureChallenge,
  DigitalSignatureVerificationResult,
  KeyPairMetadata,
} from "@/features/customer-intelligence/types";
import {
  getCryptoKeyRecord,
  listCryptoKeyRecordsForCustomer,
  saveCryptoKeyRecord,
  type StoredCryptoKeyRecord,
} from "@/features/customer-intelligence/utils/cryptoKeyStore";
import { computeBytesSha256Hex } from "@/features/customer-intelligence/utils/sha256";

function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function generateRandomNonceHex(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function requireSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto?.subtle === "undefined") {
    throw new Error(
      "Web Crypto SubtleCrypto is unavailable. Run in a secure context (HTTPS or localhost).",
    );
  }
  return globalThis.crypto.subtle;
}

/**
 * Generates an ECDSA P-256 key pair where the private key is strictly non-extractable.
 * Only the public SPKI key and fingerprint are returned/registered; private keys never leave the client.
 */
export async function generateDeviceEcdsaKeyPair(
  customerId: string,
  deviceId: string,
): Promise<{
  metadata: KeyPairMetadata;
  record: StoredCryptoKeyRecord;
}> {
  const subtle = requireSubtleCrypto();

  const keyPair = await subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );

  if (keyPair.privateKey.extractable) {
    throw new Error(
      "Browser returned an extractable private key; refusing insecure key creation.",
    );
  }

  const spkiBuffer = await subtle.exportKey("spki", keyPair.publicKey);
  const publicKeySpkiBase64 = arrayBufferToBase64(spkiBuffer);
  const publicKeyFingerprintSha256 = await computeBytesSha256Hex(spkiBuffer);
  const createdAt = new Date().toISOString();
  const keyId = `key_ecdsa_${publicKeyFingerprintSha256.slice(0, 12)}`;

  const record: StoredCryptoKeyRecord = {
    keyId,
    customerId,
    deviceId,
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
    publicKeySpkiBase64,
    publicKeyFingerprintSha256,
    createdAt,
    registeredWithAdapter: true,
  };

  const storageBackend = await saveCryptoKeyRecord(record);

  return {
    record,
    metadata: {
      keyId,
      customerId,
      deviceId,
      algorithm: "ECDSA-P256",
      privateKeyExtractable: keyPair.privateKey.extractable,
      storageBackend,
      publicKeySpkiBase64,
      publicKeyFingerprintSha256,
      createdAt,
      registeredWithAdapter: true,
    },
  };
}

export async function loadStoredKeyMetadataForCustomer(
  customerId: string,
): Promise<KeyPairMetadata[]> {
  const records = await listCryptoKeyRecordsForCustomer(customerId);
  return records.map((rec) => ({
    keyId: rec.keyId,
    customerId: rec.customerId,
    deviceId: rec.deviceId,
    algorithm: "ECDSA-P256",
    privateKeyExtractable: rec.privateKey.extractable,
    storageBackend:
      typeof window !== "undefined" && typeof window.indexedDB !== "undefined"
        ? "indexeddb"
        : "memory_only",
    publicKeySpkiBase64: rec.publicKeySpkiBase64,
    publicKeyFingerprintSha256: rec.publicKeyFingerprintSha256,
    createdAt: rec.createdAt,
    registeredWithAdapter: rec.registeredWithAdapter,
  }));
}

/**
 * Creates a fresh single-use cryptographic challenge via the local challenge adapter
 * when Person 2's backend challenge endpoint is unavailable.
 */
export function createFreshChallenge(params: {
  customerId: string;
  deviceId: string;
  keyId: string;
  ttlSeconds?: number;
}): DigitalSignatureChallenge {
  const { customerId, deviceId, keyId, ttlSeconds = 120 } = params;
  const issuedMs = Date.now();
  const issuedAt = new Date(issuedMs).toISOString();
  const expiresAt = new Date(issuedMs + ttlSeconds * 1000).toISOString();
  const nonce = generateRandomNonceHex(24);
  const challengeId = `chl_${nonce.slice(0, 16)}`;
  const canonicalPayload = `riskpulse:v1|${challengeId}|${customerId}|${deviceId}|${nonce}|${issuedAt}`;

  return {
    challengeId,
    customerId,
    deviceId,
    keyId,
    nonce,
    canonicalPayload,
    issuedAt,
    expiresAt,
    consumed: false,
    isSynthetic: true,
  };
}

/**
 * Signs a challenge payload using the non-extractable ECDSA P-256 private CryptoKey and SHA-256.
 */
export async function signChallengeWithStoredKey(
  keyId: string,
  canonicalPayload: string,
  explicitPrivateKey?: CryptoKey,
): Promise<string> {
  const subtle = requireSubtleCrypto();
  let privateKey = explicitPrivateKey;

  if (!privateKey) {
    const stored = await getCryptoKeyRecord(keyId);
    if (!stored) {
      throw new Error(
        `Signing key "${keyId}" not found in local IndexedDB keystore.`,
      );
    }
    privateKey = stored.privateKey;
  }

  const payloadBytes = new TextEncoder().encode(canonicalPayload);
  const signatureBuffer = await subtle.sign(
    { name: "ECDSA", hash: { name: "SHA-256" } },
    privateKey,
    payloadBytes,
  );

  return arrayBufferToBase64(signatureBuffer);
}

/**
 * In-memory replay tracker for the local cryptographic verifier adapter.
 */
export class LocalSignatureChallengeRegistry {
  private readonly challenges = new Map<string, DigitalSignatureChallenge>();
  private readonly publicKeys = new Map<string, string>();

  registerPublicKey(keyId: string, publicKeySpkiBase64: string): void {
    this.publicKeys.set(keyId, publicKeySpkiBase64);
  }

  issueChallenge(params: {
    customerId: string;
    deviceId: string;
    keyId: string;
    ttlSeconds?: number;
  }): DigitalSignatureChallenge {
    const challenge = createFreshChallenge(params);
    this.challenges.set(challenge.challengeId, challenge);
    return challenge;
  }

  /**
   * Verifies an ECDSA SHA-256 signature against the registered public key,
   * rejecting unknown, expired, replayed, or tampered challenges/signatures.
   */
  async verifySignature(params: {
    keyId: string;
    challengeId: string;
    payloadToVerify: string;
    signatureBase64: string;
    publicKeySpkiBase64Override?: string;
  }): Promise<DigitalSignatureVerificationResult> {
    const subtle = requireSubtleCrypto();
    const verifiedAt = new Date().toISOString();
    const baseNote =
      "Verified via local Web Crypto adapter (Person 2 backend verifier unavailable). Proves possession of the registered ECDSA P-256 private key only, not human identity.";

    const challenge = this.challenges.get(params.challengeId);
    if (!challenge) {
      return {
        verified: false,
        keyId: params.keyId,
        challengeId: params.challengeId,
        algorithm: "ECDSA-P256-SHA256",
        verificationMode: "local_cryptographic_adapter",
        verifiedAt,
        rejectionReason: "Unknown challengeId.",
        assuranceNote: baseNote,
        isSynthetic: true,
      };
    }

    if (challenge.consumed) {
      return {
        verified: false,
        keyId: params.keyId,
        challengeId: params.challengeId,
        algorithm: "ECDSA-P256-SHA256",
        verificationMode: "local_cryptographic_adapter",
        verifiedAt,
        rejectionReason:
          "Replay rejected: challenge has already been consumed.",
        assuranceNote: baseNote,
        isSynthetic: true,
      };
    }

    if (Date.now() > Date.parse(challenge.expiresAt)) {
      return {
        verified: false,
        keyId: params.keyId,
        challengeId: params.challengeId,
        algorithm: "ECDSA-P256-SHA256",
        verificationMode: "local_cryptographic_adapter",
        verifiedAt,
        rejectionReason: "Challenge expired before verification.",
        assuranceNote: baseNote,
        isSynthetic: true,
      };
    }

    if (params.payloadToVerify !== challenge.canonicalPayload) {
      return {
        verified: false,
        keyId: params.keyId,
        challengeId: params.challengeId,
        algorithm: "ECDSA-P256-SHA256",
        verificationMode: "local_cryptographic_adapter",
        verifiedAt,
        rejectionReason: "Challenge payload mismatch (tampered payload).",
        assuranceNote: baseNote,
        isSynthetic: true,
      };
    }

    const spkiBase64 =
      params.publicKeySpkiBase64Override ?? this.publicKeys.get(params.keyId);
    if (!spkiBase64) {
      return {
        verified: false,
        keyId: params.keyId,
        challengeId: params.challengeId,
        algorithm: "ECDSA-P256-SHA256",
        verificationMode: "local_cryptographic_adapter",
        verifiedAt,
        rejectionReason: "Registered public key not found.",
        assuranceNote: baseNote,
        isSynthetic: true,
      };
    }

    try {
      const spkiBytes = base64ToUint8Array(spkiBase64);
      const importedPublicKey = await subtle.importKey(
        "spki",
        new Uint8Array(spkiBytes).buffer,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"],
      );

      const sigBytes = base64ToUint8Array(params.signatureBase64);
      const payloadBytes = new TextEncoder().encode(params.payloadToVerify);

      const isValid = await subtle.verify(
        { name: "ECDSA", hash: { name: "SHA-256" } },
        importedPublicKey,
        new Uint8Array(sigBytes).buffer,
        payloadBytes,
      );

      if (isValid) {
        challenge.consumed = true;
      }

      return {
        verified: isValid,
        keyId: params.keyId,
        challengeId: params.challengeId,
        algorithm: "ECDSA-P256-SHA256",
        verificationMode: "local_cryptographic_adapter",
        verifiedAt,
        rejectionReason: isValid
          ? undefined
          : "ECDSA SHA-256 cryptographic signature check failed.",
        assuranceNote: baseNote,
        isSynthetic: true,
      };
    } catch (err) {
      return {
        verified: false,
        keyId: params.keyId,
        challengeId: params.challengeId,
        algorithm: "ECDSA-P256-SHA256",
        verificationMode: "local_cryptographic_adapter",
        verifiedAt,
        rejectionReason:
          err instanceof Error ? err.message : "Malformed signature encoding.",
        assuranceNote: baseNote,
        isSynthetic: true,
      };
    }
  }
}

export function tamperBase64Signature(signatureBase64: string): string {
  const bytes = base64ToUint8Array(signatureBase64);
  if (bytes.length === 0) return signatureBase64;
  bytes[0] = bytes[0] ^ 0xff;
  return arrayBufferToBase64(bytes);
}

/**
 * Formats an SPKI Base64 public key into standard PEM (`-----BEGIN PUBLIC KEY-----`)
 * accepted by Person 2's POST /api/devices/register endpoint.
 */
export function spkiBase64ToPem(spkiBase64: string): string {
  const lines = spkiBase64.match(/.{1,64}/g) ?? [spkiBase64];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----`;
}

function encodeDerInteger(raw: Uint8Array): Uint8Array {
  let offset = 0;
  while (offset < raw.length - 1 && raw[offset] === 0) {
    offset += 1;
  }
  const sliced = raw.slice(offset);
  const needsZeroPad = (sliced[0] & 0x80) !== 0;
  const len = sliced.length + (needsZeroPad ? 1 : 0);
  const out = new Uint8Array(2 + len);
  out[0] = 0x02; // INTEGER tag
  out[1] = len;
  if (needsZeroPad) {
    out[2] = 0x00;
    out.set(sliced, 3);
  } else {
    out.set(sliced, 2);
  }
  return out;
}

/**
 * Converts a Web Crypto IEEE P1363 ECDSA P-256 signature (64 bytes r||s)
 * into ASN.1 DER format expected by Node's crypto.verify('sha256', ...).
 */
export function p1363ToDerBase64(p1363Base64: string): string {
  const raw = base64ToUint8Array(p1363Base64);
  if (raw.length !== 64) {
    throw new Error(`Expected 64-byte P-256 P1363 signature, got ${raw.length} bytes.`);
  }
  const rDer = encodeDerInteger(raw.slice(0, 32));
  const sDer = encodeDerInteger(raw.slice(32, 64));
  const seqLen = rDer.length + sDer.length;
  const der = new Uint8Array(2 + seqLen);
  der[0] = 0x30; // SEQUENCE tag
  der[1] = seqLen;
  der.set(rDer, 2);
  der.set(sDer, 2 + rDer.length);
  return arrayBufferToBase64(der);
}
