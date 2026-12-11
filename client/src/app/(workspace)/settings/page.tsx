"use client";

import * as React from "react";
import {
  Bell,
  CheckCircle2,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { useAuth } from "@/features/auth";
import { resolveEffectiveTheme } from "@/features/settings/preferences";
import type {
  AutoRefreshIntervalSeconds,
  TableDensityPreference,
  ThemePreference,
} from "@/types/risk";

const APPEARANCE_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    value: "light",
    label: "Light theme",
    description: "Bright warm workspace with high contrast.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark theme",
    description: "Low-glare charcoal surface for extended review.",
    icon: Moon,
  },
  {
    value: "system",
    label: "System default",
    description: "Matches your operating system appearance.",
    icon: Monitor,
  },
];

const NOTIFICATION_TOGGLES = [
  {
    key: "criticalAlerts",
    label: "Critical alerts",
    description: "Immediate notification when critical-risk activity occurs.",
  },
  {
    key: "highAlerts",
    label: "High-risk alerts",
    description: "Notify when high-risk transactions or accounts are flagged.",
  },
  {
    key: "mediumAlerts",
    label: "Medium-risk alerts",
    description: "Notify when medium-risk anomalies require monitoring.",
  },
  {
    key: "realtimeBrowserBanner",
    label: "Real-time notifications",
    description: "Show live alert banners and indicator dots as events arrive.",
  },
] as const;

const REFRESH_OPTIONS: Array<{
  value: AutoRefreshIntervalSeconds;
  label: string;
}> = [
  { value: 0, label: "Off" },
  { value: 15, label: "15 seconds" },
  { value: 30, label: "30 seconds" },
  { value: 60, label: "1 minute" },
  { value: 300, label: "5 minutes" },
];

export default function SettingsPage() {
  const {
    notificationPrefs,
    appPrefs,
    updateNotificationPrefs,
    updateAppPrefs,
  } = useAuth();
  const [savedLabel, setSavedLabel] = React.useState<string | null>(null);
  const saveTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const flashSaved = (message = "Preferences saved") => {
    setSavedLabel(message);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      setSavedLabel(null);
    }, 2400);
  };

  const effectiveTheme = resolveEffectiveTheme(appPrefs.theme);

  const handleThemeSelect = (nextTheme: ThemePreference) => {
    updateAppPrefs({ ...appPrefs, theme: nextTheme });
    flashSaved("Appearance updated");
  };

  const handleNotificationToggle = (
    key: (typeof NOTIFICATION_TOGGLES)[number]["key"],
  ) => {
    updateNotificationPrefs({
      ...notificationPrefs,
      [key]: !notificationPrefs[key],
    });
    flashSaved("Notification preference saved");
  };

  const handleDensitySelect = (density: TableDensityPreference) => {
    updateAppPrefs({ ...appPrefs, tableDensity: density });
    flashSaved("Table density updated");
  };

  const handleRefreshChange = (seconds: AutoRefreshIntervalSeconds) => {
    updateAppPrefs({ ...appPrefs, autoRefreshSeconds: seconds });
    flashSaved("Dashboard auto-refresh updated");
  };

  return (
    <div
      data-ci-theme={effectiveTheme}
      className={`${effectiveTheme === "dark" ? "dark" : ""} -m-4 min-h-[calc(100vh-4rem)] p-4 transition-colors sm:-m-6 sm:p-6`}
      style={{
        backgroundColor: "var(--ci-bg)",
        color: "var(--ci-text)",
      }}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ color: "var(--ci-text)" }}
            >
              Settings
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Customise your RiskPulse workspace appearance, alerts and display
              preferences.
            </p>
          </div>

          {savedLabel ? (
            <div
              role="status"
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: "var(--ci-accent-soft)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-accent)",
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{savedLabel}</span>
            </div>
          ) : null}
        </div>

        {/* SECTION 1 — APPEARANCE */}
        <section
          aria-label="Appearance"
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="flex items-center gap-2">
            <Sun
              className="h-4 w-4"
              style={{ color: "var(--ci-accent)" }}
            />
            <h2
              className="text-base font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Appearance
            </h2>
          </div>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Choose how RiskPulse looks across all pages.
          </p>

          <div
            role="radiogroup"
            aria-label="Workspace theme"
            className="mt-4 grid gap-3 sm:grid-cols-3"
          >
            {APPEARANCE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = appPrefs.theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => handleThemeSelect(option.value)}
                  className="flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--ci-accent-soft)"
                      : "var(--ci-subtle)",
                    borderColor: isSelected
                      ? "var(--ci-accent)"
                      : "var(--ci-border)",
                  }}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <Icon
                      className="h-4 w-4"
                      style={{
                        color: isSelected
                          ? "var(--ci-accent)"
                          : "var(--ci-text-secondary)",
                      }}
                    />
                    <span
                      className="h-3.5 w-3.5 rounded-full border-2"
                      style={{
                        borderColor: isSelected
                          ? "var(--ci-accent)"
                          : "var(--ci-border)",
                        backgroundColor: isSelected
                          ? "var(--ci-accent)"
                          : "transparent",
                      }}
                    />
                  </div>
                  <span
                    className="mt-2.5 text-xs font-semibold"
                    style={{ color: "var(--ci-text)" }}
                  >
                    {option.label}
                  </span>
                  <span
                    className="mt-0.5 text-[11px] leading-snug"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 2 — NOTIFICATIONS */}
        <section
          aria-label="Notifications"
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="flex items-center gap-2">
            <Bell
              className="h-4 w-4"
              style={{ color: "var(--ci-accent)" }}
            />
            <h2
              className="text-base font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Notifications
            </h2>
          </div>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Select which live alert notifications appear in your workspace.
          </p>

          <div className="mt-4 divide-y" style={{ borderColor: "var(--ci-border)" }}>
            {NOTIFICATION_TOGGLES.map((item) => {
              const checked = notificationPrefs[item.key];
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  style={{ borderColor: "var(--ci-border)" }}
                >
                  <div>
                    <p
                      className="text-xs font-semibold"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {item.label}
                    </p>
                    <p
                      className="mt-0.5 text-[11px]"
                      style={{ color: "var(--ci-text-secondary)" }}
                    >
                      {item.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={item.label}
                    onClick={() => handleNotificationToggle(item.key)}
                    className="inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: checked
                        ? "var(--ci-accent)"
                        : "var(--ci-border)",
                    }}
                  >
                    <span
                      className="h-5 w-5 rounded-full bg-white shadow-sm transition-transform"
                      style={{
                        transform: checked
                          ? "translateX(20px)"
                          : "translateX(0px)",
                      }}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION 3 — DISPLAY PREFERENCES */}
        <section
          aria-label="Display Preferences"
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="h-4 w-4"
              style={{ color: "var(--ci-accent)" }}
            />
            <h2
              className="text-base font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Display Preferences
            </h2>
          </div>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            Adjust table spacing and dashboard refresh cadence.
          </p>

          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            {/* Table Density */}
            <div className="space-y-2">
              <p
                className="text-xs font-semibold"
                style={{ color: "var(--ci-text)" }}
              >
                Table density
              </p>
              <div
                role="radiogroup"
                aria-label="Table density"
                className="grid grid-cols-2 gap-2"
              >
                {(
                  [
                    { value: "comfortable", label: "Comfortable" },
                    { value: "compact", label: "Compact" },
                  ] as const
                ).map((option) => {
                  const active = appPrefs.tableDensity === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => handleDensitySelect(option.value)}
                      className="h-9 rounded-lg border text-xs font-semibold transition-colors cursor-pointer"
                      style={
                        active
                          ? {
                              backgroundColor: "var(--ci-accent)",
                              borderColor: "var(--ci-accent)",
                              color: "#FFFFFF",
                            }
                          : {
                              backgroundColor: "var(--ci-subtle)",
                              borderColor: "var(--ci-border)",
                              color: "var(--ci-text)",
                            }
                      }
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dashboard Auto-Refresh Interval */}
            <div className="space-y-2">
              <label
                htmlFor="dashboard-auto-refresh"
                className="block text-xs font-semibold"
                style={{ color: "var(--ci-text)" }}
              >
                Dashboard auto-refresh interval
              </label>
              <select
                id="dashboard-auto-refresh"
                value={appPrefs.autoRefreshSeconds}
                onChange={(e) =>
                  handleRefreshChange(
                    Number(e.target.value) as AutoRefreshIntervalSeconds,
                  )
                }
                className="h-9 w-full rounded-lg border px-3 text-xs font-medium focus:outline-none"
                style={{
                  backgroundColor: "var(--ci-bg)",
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text)",
                }}
              >
                {REFRESH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
