import { io, type Socket } from "socket.io-client";
import { env } from "@/config/env";
import { getAuthToken } from "@/lib/apiClient";
import { mapBackendAlertToItem } from "@/services/api/riskpulse";
import type { AlertItem } from "@/types/risk";

export type RealtimeChannelState =
  | "unconfigured"
  | "ready_for_socket_io"
  | "connected"
  | "error";

export interface RealtimeStatusInfo {
  state: RealtimeChannelState;
  endpoint: string | null;
  label: string;
}

export function getRealtimeAlertStatus(): RealtimeStatusInfo {
  if (!env.wsUrl) {
    return {
      state: "unconfigured",
      endpoint: null,
      label: "Live Stream Offline",
    };
  }

  return {
    state: "ready_for_socket_io",
    endpoint: env.wsUrl,
    label: "Live Stream Standby",
  };
}

export interface LiveTransactionStreamItem {
  id: string;
  customerId: string;
  amount: number;
  currency: string;
  channel: string;
  status: string;
  riskScore: number | null;
  riskLevel: string | null;
  timestamp: string;
  customer?: { id: string; externalId: string; fullName: string };
}

interface SocketAlertEnvelope {
  event: "alert:created" | "alert:updated";
  timestamp: string;
  alert: Parameters<typeof mapBackendAlertToItem>[0];
}

interface SocketTransactionEnvelope {
  event: "transaction:created";
  timestamp: string;
  transaction: LiveTransactionStreamItem;
}

/**
 * Connects to the RiskPulse Socket.IO server using JWT handshake auth
 * and subscribes to live alert:created, alert:updated, and transaction:created events.
 */
export function connectAlertSocket(handlers: {
  onStatusChange: (status: RealtimeStatusInfo) => void;
  onAlertCreated?: (alert: AlertItem) => void;
  onAlertUpdated?: (alert: AlertItem) => void;
  onTransactionCreated?: (tx: LiveTransactionStreamItem) => void;
}): () => void {
  const token = getAuthToken();
  if (!env.wsUrl || !token) {
    handlers.onStatusChange(getRealtimeAlertStatus());
    return () => {};
  }

  const socket: Socket = io(env.wsUrl, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnectionAttempts: 5,
  });

  socket.on("connect", () => {
    handlers.onStatusChange({
      state: "connected",
      endpoint: env.wsUrl,
      label: "Live Connected",
    });
  });

  socket.on("alert:created", (payload: SocketAlertEnvelope) => {
    if (payload?.alert && handlers.onAlertCreated) {
      handlers.onAlertCreated(mapBackendAlertToItem(payload.alert));
    }
  });

  socket.on("alert:updated", (payload: SocketAlertEnvelope) => {
    if (payload?.alert && handlers.onAlertUpdated) {
      handlers.onAlertUpdated(mapBackendAlertToItem(payload.alert));
    }
  });

  socket.on("transaction:created", (payload: SocketTransactionEnvelope) => {
    if (payload?.transaction && handlers.onTransactionCreated) {
      handlers.onTransactionCreated(payload.transaction);
    }
  });

  socket.on("connect_error", () => {
    handlers.onStatusChange({
      state: "error",
      endpoint: env.wsUrl,
      label: "Reconnecting...",
    });
  });

  socket.on("disconnect", () => {
    handlers.onStatusChange(getRealtimeAlertStatus());
  });

  return () => {
    socket.disconnect();
  };
}
