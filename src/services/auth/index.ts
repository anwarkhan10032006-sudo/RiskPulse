import { env, hasConfiguredBackend } from "@/config/env";
import { apiClient } from "@/services/api/client";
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "RP";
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
      const response = await apiClient.post<AuthUser>("/auth/login", {
        email: payload.email,
        password: payload.password,
      });
      return {
        user: response.data,
        isDemoSession: false,
      };
    } catch (error) {
      if (!env.enableDemoData) {
        throw error;
      }
    }
  }

  if (!env.enableDemoData) {
    throw new Error("Authentication backend is not configured.");
  }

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
    message: "Signed in using demo session mode (backend not connected).",
  };
}

export async function registerUser(
  payload: RegisterPayload,
): Promise<AuthActionResult> {
  if (hasConfiguredBackend()) {
    try {
      const response = await apiClient.post<AuthUser>("/auth/register", {
        name: payload.name,
        email: payload.email,
        password: payload.password,
        role: payload.role,
        department: payload.department,
      });
      return {
        user: response.data,
        isDemoSession: false,
      };
    } catch (error) {
      if (!env.enableDemoData) {
        throw error;
      }
    }
  }

  if (!env.enableDemoData) {
    throw new Error("Registration backend is not configured.");
  }

  return {
    user: buildDemoUser(
      payload.name,
      payload.email,
      payload.role,
      payload.department || "Financial Risk Operations",
    ),
    isDemoSession: true,
    message: "Demo account initialized locally (backend not connected).",
  };
}

export async function requestPasswordReset(
  email: string,
): Promise<{ accepted: boolean; isDemo: boolean; message: string }> {
  if (hasConfiguredBackend()) {
    try {
      await apiClient.post("/auth/forgot-password", { email });
      return {
        accepted: true,
        isDemo: false,
        message: "If an account exists for that address, reset instructions have been sent.",
      };
    } catch (error) {
      if (!env.enableDemoData) {
        throw error;
      }
    }
  }

  return {
    accepted: true,
    isDemo: true,
    message:
      "Demo mode: Password reset dispatch requires Person 2's backend mail/auth service.",
  };
}

export async function logoutUser(): Promise<void> {
  if (hasConfiguredBackend()) {
    try {
      await apiClient.post("/auth/logout");
    } catch {
      // Clear local UI session even if backend endpoint is unreachable during demo.
    }
  }
}

export async function updateUserProfile(
  updates: Partial<Pick<AuthUser, "name" | "department">>,
): Promise<{ isDemo: boolean }> {
  if (hasConfiguredBackend()) {
    try {
      await apiClient.patch("/auth/profile", updates);
      return { isDemo: false };
    } catch (error) {
      if (!env.enableDemoData) throw error;
    }
  }
  return { isDemo: true };
}

export async function changeUserPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ isDemo: boolean; message: string }> {
  if (hasConfiguredBackend()) {
    try {
      await apiClient.post("/auth/change-password", payload);
      return { isDemo: false, message: "Password updated successfully." };
    } catch (error) {
      if (!env.enableDemoData) throw error;
    }
  }
  return {
    isDemo: true,
    message:
      "Demo mode validated your password form; actual credential update awaits Person 2's backend.",
  };
}
