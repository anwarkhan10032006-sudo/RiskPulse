import { env, hasConfiguredBackend } from "@/config/env";
import { ApiClientError, type ApiResponse } from "@/types/api";

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
  skipAuth?: boolean;
}

type UnauthorizedHandler = () => void;

const AUTH_TOKEN_STORAGE_KEY = "riskpulse_auth_token";

let inMemoryAuthToken: string | null = null;
let onUnauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Registers a callback invoked when the backend returns HTTP 401.
 */
export function registerUnauthorizedHandler(
  handler: UnauthorizedHandler | null,
): void {
  onUnauthorizedHandler = handler;
}

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted browser contexts.
  }
}

export function getAuthToken(): string | null {
  if (inMemoryAuthToken) return inMemoryAuthToken;
  if (typeof window === "undefined") return null;
  try {
    const stored = window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (stored) {
      inMemoryAuthToken = stored;
      return stored;
    }
  } catch {
    // Ignore storage read errors.
  }
  return null;
}

export function clearAuthToken(): void {
  setAuthToken(null);
}

/**
 * Returns true only when the error represents an unavailable/unconfigured backend
 * (never when the backend rejected credentials, permissions, or input).
 */
export function isBackendUnavailableError(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  return (
    error.code === "BACKEND_NOT_CONFIGURED" ||
    error.code === "NETWORK_ERROR" ||
    error.code === "REQUEST_TIMEOUT" ||
    error.status === 0 ||
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504
  );
}

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined>,
): string {
  if (!hasConfiguredBackend()) {
    throw new ApiClientError({
      code: "BACKEND_NOT_CONFIGURED",
      message:
        "NEXT_PUBLIC_API_BASE_URL is not configured. Configure your backend URL or enable synthetic demo mode.",
      status: 503,
    });
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${env.apiBaseUrl}${normalizedPath}`);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

function formatBackendErrorMessage(payload: Record<string, unknown> | null, status: number): string {
  if (!payload) {
    return `Request failed with status ${status}`;
  }
  const baseMessage =
    typeof payload.message === "string"
      ? payload.message
      : typeof payload.detail === "string"
        ? payload.detail
        : `Request failed with status ${status}`;

  if (payload.errors && typeof payload.errors === "object") {
    const fieldMessages = Object.entries(
      payload.errors as Record<string, unknown>,
    )
      .flatMap(([field, msgs]) =>
        Array.isArray(msgs)
          ? msgs.map((m) => `${field}: ${String(m)}`)
          : [],
      )
      .slice(0, 3);
    if (fieldMessages.length > 0) {
      return `${baseMessage} (${fieldMessages.join("; ")})`;
    }
  }

  return baseMessage;
}

/**
 * Centralised HTTP client aligned with Person 2's Express + Bearer JWT backend.
 * Normalizes `{ success, message, data }` envelopes into `ApiResponse<T>`.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const { body, params, timeoutMs = 15000, headers, skipAuth = false, ...rest } =
    options;
  const url = buildUrl(path, params);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const token = skipAuth ? null : getAuthToken();

  try {
    const response = await fetch(url, {
      ...rest,
      credentials: "include",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const contentType = response.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const payload = isJson
      ? ((await response.json()) as Record<string, unknown> | null)
      : null;

    if (!response.ok) {
      if (response.status === 401 && !skipAuth && onUnauthorizedHandler) {
        onUnauthorizedHandler();
      }

      throw new ApiClientError({
        code:
          (typeof payload?.code === "string" ? payload.code : undefined) ??
          `HTTP_${response.status}`,
        message: formatBackendErrorMessage(payload, response.status),
        status: response.status,
        details:
          payload?.errors && typeof payload.errors === "object"
            ? (payload.errors as Record<string, unknown>)
            : (payload?.details as Record<string, unknown> | undefined),
      });
    }

    if (payload && typeof payload === "object" && "data" in payload) {
      return {
        data: payload.data as T,
        meta:
          payload.meta && typeof payload.meta === "object"
            ? (payload.meta as ApiResponse<T>["meta"])
            : undefined,
      };
    }

    return { data: payload as T };
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiClientError({
        code: "REQUEST_TIMEOUT",
        message: "The server took too long to respond. Please try again.",
        status: 408,
      });
    }

    throw new ApiClientError({
      code: "NETWORK_ERROR",
      message: "Unable to reach the RiskPulse backend service.",
      status: 0,
    });
  } finally {
    clearTimeout(timer);
  }
}

export interface BackendHealthStatus {
  reachable: boolean;
  status: "ok" | "degraded" | "offline";
  database: "connected" | "disconnected" | "unknown";
  timestamp?: string;
}

export async function checkBackendHealth(): Promise<BackendHealthStatus> {
  if (!hasConfiguredBackend()) {
    return {
      reachable: false,
      status: "offline",
      database: "unknown",
    };
  }
  try {
    const res = await apiRequest<{
      status: "ok" | "degraded";
      database: "connected" | "disconnected";
      timestamp?: string;
    }>("/health", { method: "GET", skipAuth: true, timeoutMs: 5000 });
    return {
      reachable: true,
      status: res.data.status,
      database: res.data.database,
      timestamp: res.data.timestamp,
    };
  } catch {
    return {
      reachable: false,
      status: "offline",
      database: "unknown",
    };
  }
}

export const apiClient = {
  get: <T>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "POST", body }),
  put: <T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "PUT", body }),
  patch: <T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "DELETE" }),
};
