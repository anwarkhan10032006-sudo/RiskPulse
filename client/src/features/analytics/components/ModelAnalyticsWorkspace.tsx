"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Moon, RefreshCw, Sun } from "lucide-react";
import { useAuth } from "@/features/auth";
import {
  fetchModelAnalyticsData,
  updateDetectionRuleStatus,
} from "../analyticsApi";
import type { DetectionRuleItem, ModelAnalyticsData } from "../types";
import { DetectionOverviewSection } from "./DetectionOverviewSection";
import { DetectionPerformanceSection } from "./DetectionPerformanceSection";
import { DetectionRulesSection } from "./DetectionRulesSection";

const THEME_STORAGE_KEY = "riskpulse_ci_theme";
const THEME_EVENT = "riskpulse-ci-theme-change";

function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function getClientThemeSnapshot(): "light" | "dark" {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark"
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

export function ModelAnalyticsWorkspace() {
  const { user } = useAuth();
  const isAdmin = user.role === "Admin";

  const theme = React.useSyncExternalStore(
    subscribeTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot,
  );

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const [refreshTick, setRefreshTick] = React.useState(0);
  const [loadState, setLoadState] = React.useState<{
    tick: number;
    data: ModelAnalyticsData | null;
    error: string | null;
  }>({ tick: -1, data: null, error: null });

  const [savingRuleCode, setSavingRuleCode] = React.useState<string | null>(
    null,
  );
  const [statusBanner, setStatusBanner] = React.useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();

    void fetchModelAnalyticsData(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadState({ tick: refreshTick, data, error: null });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadState((prev) => ({
          tick: refreshTick,
          data: prev.data,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load model analytics. Please try again.",
        }));
      });

    return () => controller.abort();
  }, [refreshTick]);

  const loading = loadState.tick !== refreshTick;
  const data = loadState.data;
  const error = loadState.error;

  const handleToggleRule = async (rule: DetectionRuleItem) => {
    if (!isAdmin) return;
    const nextEnabled = !rule.enabled;
    setSavingRuleCode(rule.code);
    setStatusBanner(null);

    try {
      await updateDetectionRuleStatus(rule.code, nextEnabled);
      setLoadState((prev) => {
        if (!prev.data) return prev;
        return {
          ...prev,
          data: {
            ...prev.data,
            rules: prev.data.rules.map((r) =>
              r.code === rule.code ? { ...r, enabled: nextEnabled } : r,
            ),
          },
        };
      });
      setStatusBanner({
        kind: "success",
        message: `"${rule.name}" is now ${nextEnabled ? "Active" : "Inactive"}.`,
      });
    } catch (err) {
      setStatusBanner({
        kind: "error",
        message:
          err instanceof Error
            ? err.message
            : `Unable to update "${rule.name}". Please try again.`,
      });
    } finally {
      setSavingRuleCode(null);
    }
  };

  return (
    <div
      data-ci-theme={theme}
      className={`${theme === "dark" ? "dark" : ""} -m-4 min-h-[calc(100vh-4rem)] p-4 transition-colors sm:-m-6 sm:p-6`}
      style={{
        backgroundColor: "var(--ci-bg)",
        color: "var(--ci-text)",
      }}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ color: "var(--ci-text)" }}
            >
              Model Analytics
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              See how effectively RiskPulse detects fraud and which rules need
              attention.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setStatusBanner(null);
                setRefreshTick((n) => n + 1);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              <RefreshCw
                className={
                  loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"
                }
              />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              className="inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-opacity hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              {theme === "light" ? (
                <>
                  <Moon
                    className="h-3.5 w-3.5"
                    style={{ color: "var(--ci-accent)" }}
                  />
                  <span>Dark theme</span>
                </>
              ) : (
                <>
                  <Sun
                    className="h-3.5 w-3.5"
                    style={{ color: "var(--ci-accent)" }}
                  />
                  <span>Light theme</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Rule Update Confirmation / Error Banner */}
        {statusBanner ? (
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
              statusBanner.kind === "error"
                ? "border-rose-400/50 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                : ""
            }`}
            style={
              statusBanner.kind === "success"
                ? {
                    backgroundColor: "var(--ci-accent-soft)",
                    borderColor: "var(--ci-border)",
                    color: "var(--ci-text)",
                  }
                : undefined
            }
          >
            <div className="flex items-center gap-2">
              {statusBanner.kind === "success" ? (
                <CheckCircle2
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--ci-accent)" }}
                />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{statusBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-[11px] font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Loading Skeleton */}
        {loading && !data ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-28 animate-pulse rounded-xl border"
                  style={{
                    backgroundColor: "var(--ci-card)",
                    borderColor: "var(--ci-border)",
                  }}
                />
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div
                className="h-72 animate-pulse rounded-xl border"
                style={{
                  backgroundColor: "var(--ci-card)",
                  borderColor: "var(--ci-border)",
                }}
              />
              <div
                className="h-72 animate-pulse rounded-xl border"
                style={{
                  backgroundColor: "var(--ci-card)",
                  borderColor: "var(--ci-border)",
                }}
              />
            </div>
            <div
              className="h-64 animate-pulse rounded-xl border"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
              }}
            />
          </div>
        ) : null}

        {/* API Error State */}
        {error && !loading && !data ? (
          <div
            className="flex flex-col items-center justify-center rounded-xl border px-6 py-12 text-center"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
            }}
          >
            <AlertCircle className="h-7 w-7 text-rose-500" />
            <h2
              className="mt-3 text-base font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Unable to load model analytics
            </h2>
            <p
              className="mt-1 max-w-md text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              {error}
            </p>
            <button
              type="button"
              onClick={() => setRefreshTick((n) => n + 1)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: "var(--ci-accent)" }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : null}

        {/* Exact Three Sections */}
        {data ? (
          <>
            <DetectionOverviewSection overview={data.overview} />

            <DetectionPerformanceSection
              riskDistribution={data.riskDistribution}
              topPatterns={data.topPatterns}
              trends={data.trends}
              theme={theme}
            />

            <DetectionRulesSection
              rules={data.rules}
              isAdmin={isAdmin}
              savingRuleCode={savingRuleCode}
              onToggleRule={(rule) => void handleToggleRule(rule)}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}
