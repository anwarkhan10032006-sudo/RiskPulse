export interface StoredCryptoKeyRecord {
  keyId: string;
  customerId: string;
  deviceId: string;
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  publicKeySpkiBase64: string;
  publicKeyFingerprintSha256: string;
  createdAt: string;
  registeredWithAdapter: boolean;
}

const DB_NAME = "riskpulse_ci_keystore";
const DB_VERSION = 1;
const STORE_NAME = "ecdsa_device_keys";

// Fallback in-memory handle map only when IndexedDB is unavailable (never serialized to localStorage).
const memoryKeyStore = new Map<string, StoredCryptoKeyRecord>();

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openKeyDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "keyId" });
        store.createIndex("by_customer", "customerId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Unable to open IndexedDB key store."));
  });
}

/**
 * Persists a non-extractable ECDSA CryptoKey handle in IndexedDB.
 * Private key material is never exported, serialized to JSON, or stored in localStorage.
 */
export async function saveCryptoKeyRecord(
  record: StoredCryptoKeyRecord,
): Promise<"indexeddb" | "memory_only"> {
  if (record.privateKey.extractable) {
    throw new Error(
      "Security violation: private CryptoKey must be non-extractable.",
    );
  }

  if (!hasIndexedDb()) {
    memoryKeyStore.set(record.keyId, record);
    return "memory_only";
  }

  try {
    const db = await openKeyDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("Failed to store CryptoKey handle."));
    });
    db.close();
    return "indexeddb";
  } catch {
    memoryKeyStore.set(record.keyId, record);
    return "memory_only";
  }
}

export async function getCryptoKeyRecord(
  keyId: string,
): Promise<StoredCryptoKeyRecord | null> {
  if (!hasIndexedDb()) {
    return memoryKeyStore.get(keyId) ?? null;
  }

  try {
    const db = await openKeyDatabase();
    const record = await new Promise<StoredCryptoKeyRecord | null>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(keyId);
        req.onsuccess = () =>
          resolve((req.result as StoredCryptoKeyRecord | undefined) ?? null);
        req.onerror = () =>
          reject(req.error ?? new Error("Failed to read CryptoKey handle."));
      },
    );
    db.close();
    return record ?? memoryKeyStore.get(keyId) ?? null;
  } catch {
    return memoryKeyStore.get(keyId) ?? null;
  }
}

export async function listCryptoKeyRecordsForCustomer(
  customerId: string,
): Promise<StoredCryptoKeyRecord[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryKeyStore.values()).filter(
      (item) => item.customerId === customerId,
    );
  }

  try {
    const db = await openKeyDatabase();
    const records = await new Promise<StoredCryptoKeyRecord[]>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const index = store.index("by_customer");
        const req = index.getAll(customerId);
        req.onsuccess = () =>
          resolve((req.result as StoredCryptoKeyRecord[]) ?? []);
        req.onerror = () =>
          reject(req.error ?? new Error("Failed to list CryptoKey handles."));
      },
    );
    db.close();
    return records;
  } catch {
    return Array.from(memoryKeyStore.values()).filter(
      (item) => item.customerId === customerId,
    );
  }
}
