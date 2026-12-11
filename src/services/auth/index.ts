import { env, hasConfiguredBackend } from "@/config/env";
import {
  apiClient,
  clearAuthToken,
  getAuthToken,
  isBackendUnavailableError,
  setAuthToken,
} from "@/services/api/client";
import type { AuthUser, UserRole } from "@/types/auth";

export interface LoginPayload {
  email: string;
  password: string;
  roleHint?: UserRole;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  department?: string;
}

export interface AuthActionResult {
  user: AuthUser;
  isDemoSession: boolean;
  message?: string;
}

type BackendRole = "ADMIN" | "INVESTIGATOR" | "ANALYST";

interface BackendUserDto {
  id: string;
  email: string;
  name: string;
  role: BackendRole | string;
  isActive?: boolean;
}

interface BackendAuthResponse {
  token: string;
  user: BackendUserDto;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "RP";
}

export function mapBackendRole(role: string): UserRole {
  const normalized = role.toUpperCase();
  if (normalized === "ADMIN") return "Admin";
  if (normalized === "INVESTIGATOR") return "Investigator";
  return "Analyst";
}

export function toBackendRole(role: UserRole): BackendRole {
  if (role === "Admin") return "ADMIN";
  if (role === "Investigator") return "INVESTIGATOR";
  return "ANALYST";
}

function mapBackendUser(dto: BackendUserDto, department = "Financial Risk Operations"): AuthUser {
  return {
    id: dto.id,
    name: dto.name,
    email: dto.email,
    role: mapBackendRole(dto.role),
    department,
    avatarInitials: getInitials(dto.name),
  };
}

function buildDemoUser(
  name: string,
  email: string,
  role: UserRole,
  department = "Financial Risk Operations",
): AuthUser {
  return {
    id: `demo-${role.toLowerCase()}`,
    name,
    email,
    role,
    department,
    avatarInitials: getInitials(name),
  };
}

export async function loginUser(payload: LoginPayload): Promise<AuthActionResult> {
  if (hasConfiguredBackend()) {
    try {
      const response = await apiClient.post<BackendAuthResponse>(
        "/auth/login",
        {
          email: payload.email,
          password: payload.password,
        },
        { skipAuth: true },
      );
      setAuthToken(response.data.token);
      return {
        user: mapBackendUser(response.data.user),
        isDemoSession: false,
      };
    } catch (error) {
      // Only fall back to demo mode if the backend itself is unreachable/offline.
      // Never swallow invalid credentials (401) or validation errors (400).
      if (!isBackendUnavailableError(error) || !env.enableDemoData) {
        throw error;
      }
    }
  }

  if (!env.enableDemoData) {
    throw new Error("Authentication backend is not configured.");
  }

  clearAuthToken();
  const role = payload.roleHint ?? "Investigator";
  const displayName =
    payload.email.split("@")[0]?.replace(/[._]/g, " ") || "RiskPulse Operator";
  const formattedName = displayName
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

  return {
    user: buildDemoUser(formattedName, payload.email, role),
    isDemoSession: true,
    message: "Signed in using demo session mode (backend unreachable).",
  };
}

export async function registerUser(
  payload: RegisterPayload,
): Promise<AuthActionResult> {
  if (hasConfiguredBackend()) {
    try {
      const response = await apiClient.post<BackendAuthResponse>(
        "/auth/register",
        {
          name: payload.name,
          email: payload.email,
          password: payload.password,
          role: toBackendRole(payload.role),
        },
        { skipAuth: true },
      );
      setAuthToken(response.data.token);
      return {
        user: mapBackendUser(
          response.data.user,
          payload.department || "Financial Risk Operations",
        ),
        isDemoSession: false,
      };
    } catch (error) {
      if (!isBackendUnavailableError(error) || !env.enableDemoData) {
        throw error;
      }
    }
  }

  if (!env.enableDemoData) {
    throw new Error("Registration backend is not configured.");
  }

  clearAuthToken();
  return {
    user: buildDemoUser(
      payload.name,
      payload.email,
      payload.role,
      payload.department || "Financial Risk Operations",
    ),
    isDemoSession: true,
    message: "Demo account initialized locally (backend unreachable).",
  };
}

export async function fetchCurrentSessionUser(): Promise<AuthUser | null> {
  const token = getAuthToken();
  if (!token || !hasConfiguredBackend()) {
    return null;
  }

  const response = await apiClient.get<{ user: BackendUserDto }>("/auth/me");
  return mapBackendUser(response.data.user);
}

export async function requestPasswordReset(
  _email: string,
): Promise<{ accepted: boolean; isDemo: boolean; message: string }> {
  void _email;
  return {
    accepted: false,
    isDemo: true,
    message:
      "Password reset endpoint (/api/auth/forgot-password) is not yet implemented on Person 2's backend. Contact an Admin to reset credentials.",
  };
}

export async function logoutUser(): Promise<void> {
  // Backend uses stateless Bearer JWT (/api/auth/login, /register, /me); clear token locally.
  clearAuthToken();
}

export async function updateUserProfile(
  _updates: Partial<Pick<AuthUser, "name" | "department">>,
): Promise<{ isDemo: boolean; persistedRemotely: boolean; message: string }> {
  void _updates;
  // Person 2's backend does not expose PATCH /api/auth/profile yet.
  return {
    isDemo: true,
    persistedRemotely: false,
    message:
      "Updated in current browser session. Person 2's backend does not yet expose a user profile update endpoint (PATCH /api/auth/profile).",
  };
}

export async function changeUserPassword(_payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ isDemo: boolean; persistedRemotely: boolean; message: string }> {
  void _payload;
  // Person 2's backend does not expose POST /api/auth/change-password yet.
  return {
    isDemo: true,
    persistedRemotely: false,
    message:
      "Password validation succeeded locally, but Person 2's backend does not yet expose POST /api/auth/change-password.",
  };
}
