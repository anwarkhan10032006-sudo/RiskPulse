import type {
  AlertItem,
  AutoRefreshIntervalSeconds,
  TableDensityPreference,
  ThemePreference,
  UserAppPreferences,
  UserNotificationPreferences,
} from "@/types/risk";

export const PREFERENCES_STORAGE_KEY = "riskpulse_workspace_preferences_v1";
export const CI_THEME_STORAGE_KEY = "riskpulse_ci_theme";
export const CI_THEME_EVENT = "riskpulse-ci-theme-change";

export const DEFAULT_NOTIFICATION_PREFS: UserNotificationPreferences = {
  criticalAlerts: true,
  highAlerts: true,
  mediumAlerts: true,
  lowAlerts: false,
  emailDigest: true,
  realtimeBrowserBanner: true,
};

export const DEFAULT_APP_PREFS: UserAppPreferences = {
  theme: "light",
  tableDensity: "comfortable",
  autoRefreshSeconds: 30,
  showSyntheticBadges: true,
};

const VALID_THEMES = new Set<ThemePreference>(["light", "dark", "system"]);
const VALID_DENSITIES = new Set<TableDensityPreference>([
  "comfortable",
  "compact",
]);
const VALID_REFRESH_SECONDS = new Set<AutoRefreshIntervalSeconds>([
  0, 15, 30, 60, 300,
]);

export interface StoredWorkspacePreferences {
  notificationPrefs: UserNotificationPreferences;
  appPrefs: UserAppPreferences;
}

export function loadStoredPreferences(): StoredWorkspacePreferences {
  if (typeof window === "undefined") {
    return {
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      appPrefs: DEFAULT_APP_PREFS,
    };
  }

  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) {
      // Respect legacy theme choice if present
      const legacyTheme = window.localStorage.getItem(CI_THEME_STORAGE_KEY);
      return {
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        appPrefs: {
          ...DEFAULT_APP_PREFS,
          theme:
            legacyTheme === "dark" || legacyTheme === "light"
              ? legacyTheme
              : DEFAULT_APP_PREFS.theme,
        },
      };
    }

    const parsed = JSON.parse(raw) as Partial<StoredWorkspacePreferences>;
    const rawNotif = parsed.notificationPrefs ?? ({} as Partial<UserNotificationPreferences>);
    const rawApp = parsed.appPrefs ?? ({} as Partial<UserAppPreferences>);

    const theme = VALID_THEMES.has(rawApp.theme as ThemePreference)
      ? (rawApp.theme as ThemePreference)
      : DEFAULT_APP_PREFS.theme;
    const tableDensity = VALID_DENSITIES.has(
      rawApp.tableDensity as TableDensityPreference,
    )
      ? (rawApp.tableDensity as TableDensityPreference)
      : DEFAULT_APP_PREFS.tableDensity;
    const autoRefreshSeconds = VALID_REFRESH_SECONDS.has(
      rawApp.autoRefreshSeconds as AutoRefreshIntervalSeconds,
    )
      ? (rawApp.autoRefreshSeconds as AutoRefreshIntervalSeconds)
      : DEFAULT_APP_PREFS.autoRefreshSeconds;

    return {
      notificationPrefs: {
        criticalAlerts:
          typeof rawNotif.criticalAlerts === "boolean"
            ? rawNotif.criticalAlerts
            : DEFAULT_NOTIFICATION_PREFS.criticalAlerts,
        highAlerts:
          typeof rawNotif.highAlerts === "boolean"
            ? rawNotif.highAlerts
            : DEFAULT_NOTIFICATION_PREFS.highAlerts,
        mediumAlerts:
          typeof rawNotif.mediumAlerts === "boolean"
            ? rawNotif.mediumAlerts
            : DEFAULT_NOTIFICATION_PREFS.mediumAlerts,
        lowAlerts:
          typeof rawNotif.lowAlerts === "boolean"
            ? rawNotif.lowAlerts
            : DEFAULT_NOTIFICATION_PREFS.lowAlerts,
        emailDigest:
          typeof rawNotif.emailDigest === "boolean"
            ? rawNotif.emailDigest
            : DEFAULT_NOTIFICATION_PREFS.emailDigest,
        realtimeBrowserBanner:
          typeof rawNotif.realtimeBrowserBanner === "boolean"
            ? rawNotif.realtimeBrowserBanner
            : DEFAULT_NOTIFICATION_PREFS.realtimeBrowserBanner,
      },
      appPrefs: {
        theme,
        tableDensity,
        autoRefreshSeconds,
        showSyntheticBadges:
          typeof rawApp.showSyntheticBadges === "boolean"
            ? rawApp.showSyntheticBadges
            : DEFAULT_APP_PREFS.showSyntheticBadges,
      },
    };
  } catch {
    return {
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      appPrefs: DEFAULT_APP_PREFS,
    };
  }
}

export function saveStoredPreferences(prefs: StoredWorkspacePreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage write errors
  }
}

export function resolveEffectiveTheme(
  theme: ThemePreference,
): "light" | "dark" {
  if (theme === "dark" || theme === "light") return theme;
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function applyWorkspacePreferencesToDocument(
  appPrefs: UserAppPreferences,
): "light" | "dark" {
  const resolved = resolveEffectiveTheme(appPrefs.theme);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.density = appPrefs.tableDensity;
    root.classList.toggle("dark", resolved === "dark");
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CI_THEME_STORAGE_KEY, resolved);
    } catch {
      // Ignore storage write errors
    }
    window.dispatchEvent(new Event(CI_THEME_EVENT));
  }
  return resolved;
}

/**
 * Evaluates whether a live Socket.IO alert should trigger UI notification badges/banners
 * according to the user's Notification preferences.
 */
export function shouldNotifyForAlert(
  alert: Pick<AlertItem, "severity">,
  prefs: UserNotificationPreferences,
): boolean {
  if (!prefs.realtimeBrowserBanner) return false;
  switch (alert.severity) {
    case "critical":
      return prefs.criticalAlerts;
    case "high":
      return prefs.highAlerts;
    case "medium":
      return prefs.mediumAlerts;
    default:
      return prefs.lowAlerts;
  }
}
