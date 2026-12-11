import { env, hasConfiguredBackend } from "@/config/env";
import { ApiClientError, type ApiResponse } from "@/types/api";

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
}

type UnauthorizedHandler = () => void;

let onUnauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Registers a callback invoked when the backend returns HTTP 401.
 * Used by the auth layer to clear session state and redirect safely.
 */
export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorizedHandler = handler;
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

/**
 * Centralised HTTP client for all RiskPulse frontend modules (Persons 1, 3, and 4).
 * Uses cookie-ready credentials ("include") by default and never logs sensitive tokens.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const { body, params, timeoutMs = 15000, headers, ...rest } = options;
  const url = buildUrl(path, params);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...rest,
      credentials: "include",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const contentType = response.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const payload = isJson ? await response.json() : null;

    if (!response.ok) {
      if (response.status === 401 && onUnauthorizedHandler) {
        onUnauthorizedHandler();
      }

      throw new ApiClientError({
        code: payload?.code ?? `HTTP_${response.status}`,
        message:
          payload?.message ??
          payload?.detail ??
          `Request failed with status ${response.status}`,
        status: response.status,
        details: payload?.details,
      });
    }

    if (payload && typeof payload === "object" && "data" in payload) {
      return payload as ApiResponse<T>;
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

export const apiClient = {
  get: <T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),
  put: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "DELETE" }),
};
