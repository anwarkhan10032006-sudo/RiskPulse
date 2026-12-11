"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { env } from "@/config/env";
import {
  clearAuthToken,
  getAuthToken,
  registerUnauthorizedHandler,
} from "@/services/api/client";
import {
  fetchCurrentSessionUser,
  logoutUser,
} from "@/services/auth";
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
  updateProfileState: (
    updates: Partial<Pick<AuthUser, "name" | "department">>,
  ) => void;
  updateNotificationPrefs: (prefs: UserNotificationPreferences) => void;
  updateAppPrefs: (prefs: UserAppPreferences) => void;
  logout: () => Promise<void>;
}

const DEFAULT_USER: AuthUser = {
  id: "usr-demo-investigator",
  name: "Aarav Deshmukh",
  email: "investigator@riskpulse.io",
  role: "Investigator",
  department: "Financial Crime & Fraud Ops",
  avatarInitials: "AD",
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
  const pathname = usePathname();
  const [user, setUser] = React.useState<AuthUser>(DEFAULT_USER);
  const [isAuthenticated, setIsAuthenticated] = React.useState<boolean>(() =>
    env.enableDemoData,
  );
  const [isDemoSession, setIsDemoSession] = React.useState<boolean>(() =>
    env.enableDemoData,
  );
  const [notificationPrefs, setNotificationPrefs] =
    React.useState<UserNotificationPreferences>(DEFAULT_NOTIFICATION_PREFS);
  const [appPrefs, setAppPrefs] =
    React.useState<UserAppPreferences>(DEFAULT_APP_PREFS);

  const persistUiState = React.useCallback(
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
    let active = true;
    const token = getAuthToken();

    if (token) {
      void fetchCurrentSessionUser()
        .then((liveUser) => {
          if (!active) return;
          if (liveUser) {
            setUser(liveUser);
            setIsAuthenticated(true);
            setIsDemoSession(false);
            persistUiState(liveUser, true, false);
          }
        })
        .catch(() => {
          if (!active) return;
          clearAuthToken();
          setIsAuthenticated(false);
          setIsDemoSession(true);
        });
    } else {
      void Promise.resolve().then(() => {
        if (!active) return;
        if (!env.enableDemoData) {
          setIsAuthenticated(false);
          setIsDemoSession(false);
          const isAuthRoute =
            pathname === "/login" ||
            pathname === "/register" ||
            pathname === "/forgot-password";
          if (!isAuthRoute) {
            router.replace("/login");
          }
          return;
        }
        try {
          const saved = window.sessionStorage.getItem(DEMO_USER_STORAGE_KEY);
          if (saved) {
            const parsed = JSON.parse(saved) as {
              user?: AuthUser;
              isAuthenticated?: boolean;
              isDemoSession?: boolean;
            };
            if (parsed.user && parsed.isDemoSession !== false) {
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
    }

    return () => {
      active = false;
    };
  }, [persistUiState, pathname, router]);

  React.useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearAuthToken();
      setIsAuthenticated(false);
      setIsDemoSession(env.enableDemoData);
      router.push("/login");
    });
    return () => registerUnauthorizedHandler(null);
  }, [router]);

  const setSessionUser = React.useCallback(
    (nextUser: AuthUser, isDemo: boolean) => {
      setUser(nextUser);
      setIsAuthenticated(true);
      setIsDemoSession(isDemo);
      persistUiState(nextUser, true, isDemo);
    },
    [persistUiState],
  );

  const setPreviewRole = React.useCallback(
    (role: UserRole) => {
      // Only permit UI role preview switching in demo mode; live JWT sessions enforce server RBAC.
      if (!isDemoSession) return;
      setUser((prev) => {
        const updated = { ...prev, role };
        persistUiState(updated, isAuthenticated, isDemoSession);
        return updated;
      });
    },
    [isAuthenticated, isDemoSession, persistUiState],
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
        persistUiState(updated, isAuthenticated, isDemoSession);
        return updated;
      });
    },
    [isAuthenticated, isDemoSession, persistUiState],
  );

  const logout = React.useCallback(async () => {
    await logoutUser();
    setIsAuthenticated(false);
    setIsDemoSession(env.enableDemoData);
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
