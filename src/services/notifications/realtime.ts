import { env } from "@/config/env";

export type RealtimeChannelState =
  | "unconfigured"
  | "ready_for_socket_io"
  | "connected";

export interface RealtimeStatusInfo {
  state: RealtimeChannelState;
  endpoint: string | null;
  label: string;
}

/**
 * Reports Socket.IO real-time alert readiness without fabricating an active
 * WebSocket connection when NEXT_PUBLIC_WS_URL / Person 2's gateway is absent.
 */
export function getRealtimeAlertStatus(): RealtimeStatusInfo {
  if (!env.wsUrl) {
    return {
      state: "unconfigured",
      endpoint: null,
      label: "Socket.IO Standby (Demo Snapshot Mode)",
    };
  }

  return {
    state: "ready_for_socket_io",
    endpoint: env.wsUrl,
    label: `Socket.IO Endpoint Configured (${env.wsUrl})`,
  };
}
