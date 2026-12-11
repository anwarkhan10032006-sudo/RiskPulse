"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { registerUnauthorizedHandler } from "@/services/api/client";
import { logoutUser } from "@/services/auth";
import type { AuthUser, UserRole } from "@/types/auth";
import type {
  UserAppPreferences,
  UserNotificationPreferences,
} from "@/types/risk";

interface AuthContextValue {
  user: AuthUser;
  isAuthenticated: boolean;
  isDemoSession: boolean;
  notificationPrefs: UserNotificationPreferences;
  appPrefs: UserAppPreferences;
  setSessionUser: (user: AuthUser, isDemo: boolean) => void;
  setPreviewRole: (role: UserRole) => void;
  updateProfileState: (updates: Partial<Pick<AuthUser, "name" | "department">>) => void;
  updateNotificationPrefs: (prefs: UserNotificationPreferences) => void;
  updateAppPrefs: (prefs: UserAppPreferences) => void;
  logout: () => Promise<void>;
}

const DEFAULT_USER: AuthUser = {
  id: "demo-admin",
  name: "RiskPulse Operator",
  email: "operator@riskpulse.demo",
  role: "Admin",
  department: "Financial Risk Operations",
  avatarInitials: "RO",
};

const DEFAULT_NOTIFICATION_PREFS: UserNotificationPreferences = {
  criticalAlerts: true,
  highAlerts: true,
  mediumAlerts: true,
  lowAlerts: false,
  emailDigest: true,
  realtimeBrowserBanner: true,
};

const DEFAULT_APP_PREFS: UserAppPreferences = {
  tableDensity: "comfortable",
  autoRefreshSeconds: 30,
  showSyntheticBadges: true,
};

const DEMO_USER_STORAGE_KEY = "riskpulse_demo_profile";

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = React.useState<AuthUser>(DEFAULT_USER);
  const [isAuthenticated, setIsAuthenticated] = React.useState<boolean>(true);
  const [isDemoSession, setIsDemoSession] = React.useState<boolean>(true);
  const [notificationPrefs, setNotificationPrefs] =
    React.useState<UserNotificationPreferences>(DEFAULT_NOTIFICATION_PREFS);
  const [appPrefs, setAppPrefs] =
    React.useState<UserAppPreferences>(DEFAULT_APP_PREFS);

  React.useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = window.sessionStorage.getItem(DEMO_USER_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as {
            user?: AuthUser;
            isAuthenticated?: boolean;
            isDemoSession?: boolean;
          };
          if (parsed.user) {
            setUser(parsed.user);
          }
          if (typeof parsed.isAuthenticated === "boolean") {
            setIsAuthenticated(parsed.isAuthenticated);
          }
          if (typeof parsed.isDemoSession === "boolean") {
            setIsDemoSession(parsed.isDemoSession);
          }
        }
      } catch {
        // Ignore storage read errors in restricted browsers.
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const persistDemoUiState = React.useCallback(
    (nextUser: AuthUser, nextAuth: boolean, nextDemo: boolean) => {
      try {
        window.sessionStorage.setItem(
          DEMO_USER_STORAGE_KEY,
          JSON.stringify({
            user: nextUser,
            isAuthenticated: nextAuth,
            isDemoSession: nextDemo,
          }),
        );
      } catch {
        // Ignore storage write errors.
      }
    },
    [],
  );

  React.useEffect(() => {
    registerUnauthorizedHandler(() => {
      setIsAuthenticated(false);
      router.push("/login");
    });
    return () => registerUnauthorizedHandler(null);
  }, [router]);

  const setSessionUser = React.useCallback(
    (nextUser: AuthUser, isDemo: boolean) => {
      setUser(nextUser);
      setIsAuthenticated(true);
      setIsDemoSession(isDemo);
      persistDemoUiState(nextUser, true, isDemo);
    },
    [persistDemoUiState],
  );

  const setPreviewRole = React.useCallback(
    (role: UserRole) => {
      setUser((prev) => {
        const updated = { ...prev, role };
        persistDemoUiState(updated, isAuthenticated, isDemoSession);
        return updated;
      });
    },
    [isAuthenticated, isDemoSession, persistDemoUiState],
  );

  const updateProfileState = React.useCallback(
    (updates: Partial<Pick<AuthUser, "name" | "department">>) => {
      setUser((prev) => {
        const nextName = updates.name ?? prev.name;
        const initials = nextName
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((p) => p[0] ?? "")
          .join("")
          .toUpperCase();
        const updated: AuthUser = {
          ...prev,
          ...updates,
          avatarInitials: initials || prev.avatarInitials,
        };
        persistDemoUiState(updated, isAuthenticated, isDemoSession);
        return updated;
      });
    },
    [isAuthenticated, isDemoSession, persistDemoUiState],
  );

  const logout = React.useCallback(async () => {
    await logoutUser();
    setIsAuthenticated(false);
    try {
      window.sessionStorage.removeItem(DEMO_USER_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup errors.
    }
    router.push("/login");
  }, [router]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated,
      isDemoSession,
      notificationPrefs,
      appPrefs,
      setSessionUser,
      setPreviewRole,
      updateProfileState,
      updateNotificationPrefs: setNotificationPrefs,
      updateAppPrefs: setAppPrefs,
      logout,
    }),
    [
      user,
      isAuthenticated,
      isDemoSession,
      notificationPrefs,
      appPrefs,
      setSessionUser,
      setPreviewRole,
      updateProfileState,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
