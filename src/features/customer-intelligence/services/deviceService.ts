import type {
  DeviceActivityEvent,
  DeviceRecord,
  DeviceTrustLevel,
  PermittedDeviceMetadata,
} from "@/features/customer-intelligence/types";
import type { CustomerSummary } from "@/types/risk";

/**
 * Evaluates whether a device metadata snapshot represents a new device or
 * contains unusual posture indicators compared against known devices for the customer.
 *
 * Browser metadata is NOT cryptographic device identity.
 */
export function evaluateDevicePosture(
  metadata: PermittedDeviceMetadata,
  knownDevices: readonly DeviceRecord[],
): {
  isNewDevice: boolean;
  existingMatch: DeviceRecord | null;
  unusualReasons: string[];
  trustLevel: DeviceTrustLevel;
} {
  const existingMatch =
    knownDevices.find(
      (d) => d.deviceReference === metadata.deviceReference,
    ) ?? null;

  const isNewDevice = existingMatch === null;
  const unusualReasons: string[] = [];

  if (isNewDevice && knownDevices.length > 0) {
    unusualReasons.push("Device reference has not been previously registered for this customer.");
  }

  const primaryTimezone = knownDevices[0]?.timezone;
  if (
    primaryTimezone &&
    metadata.timezone &&
    primaryTimezone !== metadata.timezone
  ) {
    unusualReasons.push(
      `Timezone shift detected (${primaryTimezone} -> ${metadata.timezone}).`,
    );
  }

  if (!metadata.isSecureContext) {
    unusualReasons.push(
      "Session is running outside a secure context (HTTPS/localhost); cryptographic key binding unavailable.",
    );
  }

  if (
    existingMatch?.cryptographicKeyId &&
    unusualReasons.length === 0
  ) {
    return {
      isNewDevice: false,
      existingMatch,
      unusualReasons,
      trustLevel: "cryptographic_bound",
    };
  }

  const trustLevel: DeviceTrustLevel =
    unusualReasons.length >= 2
      ? "anomalous"
      : isNewDevice
        ? "new"
        : existingMatch?.cryptographicKeyId
          ? "cryptographic_bound"
          : "recognized";

  return {
    isNewDevice,
    existingMatch,
    unusualReasons,
    trustLevel,
  };
}

export function registerOrUpdateDeviceRecord(
  customerId: string,
  metadata: PermittedDeviceMetadata,
  knownDevices: readonly DeviceRecord[],
): {
  record: DeviceRecord;
  isNewDevice: boolean;
} {
  const evaluation = evaluateDevicePosture(metadata, knownDevices);
  const now = new Date().toISOString();

  if (evaluation.existingMatch) {
    const event: DeviceActivityEvent = {
      id: `dev-evt-${Date.now()}`,
      deviceId: evaluation.existingMatch.deviceId,
      timestamp: now,
      action:
        evaluation.unusualReasons.length > 0
          ? "POSTURE_ALERT"
          : "DEVICE_REGISTERED",
      detail:
        evaluation.unusualReasons.length > 0
          ? `Re-observed device with posture changes: ${evaluation.unusualReasons.join(" ")}`
          : `Re-verified permitted metadata (${metadata.browserFamily} · ${metadata.timezone}).`,
      flagged: evaluation.unusualReasons.length > 0,
    };

    return {
      isNewDevice: false,
      record: {
        ...evaluation.existingMatch,
        platformSummary: metadata.platformSummary,
        browserFamily: metadata.browserFamily,
        viewportClass: metadata.viewportClass,
        timezone: metadata.timezone,
        language: metadata.language,
        lastSeenAt: now,
        isNewDevice: false,
        trustLevel: evaluation.trustLevel,
        unusualReasons: evaluation.unusualReasons,
        activityHistory: [event, ...evaluation.existingMatch.activityHistory],
        isSynthetic: true,
      },
    };
  }

  const deviceId = `DEV-${customerId.replace(/[^A-Z0-9]/gi, "").slice(-4)}-${Math.floor(100 + Math.random() * 899)}`;
  const initialEvent: DeviceActivityEvent = {
    id: `dev-evt-${Date.now()}`,
    deviceId,
    timestamp: now,
    action: knownDevices.length > 0 ? "NEW_DEVICE_OBSERVED" : "DEVICE_REGISTERED",
    detail: `Registered ${metadata.platformSummary} (${metadata.browserFamily}) in ${metadata.timezone}.`,
    flagged: evaluation.unusualReasons.length > 0,
  };

  return {
    isNewDevice: true,
    record: {
      deviceId,
      customerId,
      deviceReference: metadata.deviceReference,
      platformSummary: metadata.platformSummary,
      browserFamily: metadata.browserFamily,
      viewportClass: metadata.viewportClass,
      timezone: metadata.timezone,
      language: metadata.language,
      trustLevel: evaluation.trustLevel,
      firstSeenAt: now,
      lastSeenAt: now,
      isNewDevice: true,
      unusualReasons: evaluation.unusualReasons,
      activityHistory: [initialEvent],
      isSynthetic: true,
    },
  };
}

export function bindCryptographicKeyToDevice(
  device: DeviceRecord,
  keyId: string,
  publicKeyFingerprintSha256: string,
): DeviceRecord {
  const now = new Date().toISOString();
  const event: DeviceActivityEvent = {
    id: `dev-evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    deviceId: device.deviceId,
    timestamp: now,
    action: "KEY_BOUND",
    detail: `Bound ECDSA P-256 public key ${keyId} (SHA-256: ${publicKeyFingerprintSha256.slice(0, 16)}...).`,
    flagged: false,
  };

  return {
    ...device,
    cryptographicKeyId: keyId,
    publicKeyFingerprintSha256,
    trustLevel:
      device.unusualReasons.length >= 2 ? "anomalous" : "cryptographic_bound",
    lastSeenAt: now,
    activityHistory: [event, ...device.activityHistory],
  };
}

export function appendDeviceSignatureEvent(
  device: DeviceRecord,
  verified: boolean,
  detail: string,
): DeviceRecord {
  const now = new Date().toISOString();
  const event: DeviceActivityEvent = {
    id: `dev-evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    deviceId: device.deviceId,
    timestamp: now,
    action: verified ? "CHALLENGE_VERIFIED" : "CHALLENGE_REJECTED",
    detail,
    flagged: !verified,
  };

  return {
    ...device,
    lastSeenAt: now,
    activityHistory: [event, ...device.activityHistory],
  };
}

export function seedSyntheticDevicesFromCustomer(
  customer: CustomerSummary,
): DeviceRecord[] {
  const hasDeviceRisk = (customer.indicators ?? []).some(
    (ind) => ind.category === "device",
  );
  const deviceId = `DEV-${customer.id.replace(/[^A-Z0-9]/gi, "").slice(-4)}-01`;

  return [
    {
      deviceId,
      customerId: customer.id,
      deviceReference: `devref_seed_${customer.id.toLowerCase()}`,
      platformSummary: customer.deviceSummary,
      browserFamily: "Seeded Profile",
      viewportClass: "desktop",
      timezone: hasDeviceRisk ? "Europe/Berlin" : "Asia/Kolkata",
      language: "en-US",
      trustLevel: hasDeviceRisk ? "anomalous" : "recognized",
      firstSeenAt: customer.registeredAt,
      lastSeenAt: customer.lastActivityAt,
      isNewDevice: hasDeviceRisk,
      unusualReasons: hasDeviceRisk
        ? (customer.indicators ?? [])
            .filter((i) => i.category === "device")
            .map((i) => i.description)
        : [],
      activityHistory: [
        {
          id: `seed-evt-${customer.id}`,
          deviceId,
          timestamp: customer.lastActivityAt,
          action: hasDeviceRisk ? "NEW_DEVICE_OBSERVED" : "DEVICE_REGISTERED",
          detail: customer.deviceSummary,
          flagged: hasDeviceRisk,
        },
      ],
      isSynthetic: true,
    },
  ];
}
