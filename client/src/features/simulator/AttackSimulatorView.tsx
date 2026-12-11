"use client";

import * as React from "react";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  Moon,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from "lucide-react";
import {
  executeLiveSimulation,
  fetchSimulationHistory,
  PREDEFINED_SCENARIOS,
} from "./simulatorApi";
import type {
  DetectionOutcomeLabel,
  SimpleRiskBand,
  SimulationRunRecord,
  SimulationScenarioCode,
} from "./types";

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

function formatRunDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getOutcomeBadgeColors(outcome: DetectionOutcomeLabel): {
  bg: string;
  text: string;
} {
  switch (outcome) {
    case "Blocked":
      return { bg: "rgba(220, 38, 38, 0.14)", text: "#DC2626" };
    case "Flagged":
      return { bg: "rgba(217, 119, 54, 0.16)", text: "#D97736" };
    case "Detected":
      return { bg: "rgba(37, 99, 235, 0.14)", text: "#2563EB" };
    default:
      return { bg: "rgba(5, 150, 105, 0.14)", text: "#059669" };
  }
}

function getRiskBandColors(band: SimpleRiskBand): {
  bg: string;
  text: string;
} {
  switch (band) {
    case "High":
      return { bg: "rgba(220, 38, 38, 0.14)", text: "#DC2626" };
    case "Medium":
      return { bg: "rgba(217, 119, 54, 0.16)", text: "#D97736" };
    default:
      return { bg: "rgba(5, 150, 105, 0.14)", text: "#059669" };
  }
}

export function AttackSimulatorView() {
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

  const [historyTick, setHistoryTick] = React.useState(0);
  const [historyState, setHistoryState] = React.useState<{
    tick: number;
    runs: SimulationRunRecord[];
    error: string | null;
  }>({ tick: -1, runs: [], error: null });

  const [selectedRunId, setSelectedRunId] = React.useState<string | null>(null);
  const [runningScenario, setRunningScenario] =
    React.useState<SimulationScenarioCode | null>(null);
  const [runError, setRunError] = React.useState<{
    scenarioCode: SimulationScenarioCode;
    message: string;
  } | null>(null);

  // Load persisted simulation history from GET /api/simulator/scenarios
  React.useEffect(() => {
    const controller = new AbortController();

    void fetchSimulationHistory(controller.signal)
      .then((runs) => {
        if (controller.signal.aborted) return;
        setHistoryState({ tick: historyTick, runs, error: null });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setHistoryState((prev) => ({
          tick: historyTick,
          runs: prev.runs,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load simulation history.",
        }));
      });

    return () => controller.abort();
  }, [historyTick]);

  const runs = historyState.runs;
  const loadingHistory = historyState.tick !== historyTick;
  const historyError = historyState.error;

  const activeRun = React.useMemo(() => {
    if (!selectedRunId) return null;
    return runs.find((item) => item.id === selectedRunId) ?? null;
  }, [runs, selectedRunId]);

  const handleRunScenario = async (scenarioCode: SimulationScenarioCode) => {
    setRunningScenario(scenarioCode);
    setRunError(null);
    try {
      const result = await executeLiveSimulation(scenarioCode);
      setHistoryState((prev) => ({
        tick: prev.tick,
        runs: [result, ...prev.runs.filter((r) => r.id !== result.id)],
        error: null,
      }));
      setSelectedRunId(result.id);
    } catch (err) {
      setRunError({
        scenarioCode,
        message:
          err instanceof Error
            ? err.message
            : "Unable to run the selected simulation. Please try again.",
      });
    } finally {
      setRunningScenario(null);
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
              Attack Simulator
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Choose a fraud scenario, run the simulation, and see whether
              RiskPulse detects it.
            </p>
          </div>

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

        {/* Single Compact Synthetic Data Notice */}
        <div
          className="flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs"
          style={{
            backgroundColor: "var(--ci-accent-soft)",
            borderColor: "var(--ci-border)",
            color: "var(--ci-text)",
          }}
        >
          <Info
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: "var(--ci-accent)" }}
          />
          <span>
            Simulations run on synthetic test data only and do not alter or
            affect real customer records.
          </span>
        </div>

        {/* SECTION 1 — ATTACK SCENARIOS */}
        <section aria-label="Attack Scenarios" className="space-y-3">
          <div>
            <h2
              className="text-base font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Attack Scenarios
            </h2>
            <p
              className="text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Select one of the six fraud scenarios below to test detection.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PREDEFINED_SCENARIOS.map((scenario) => {
              const isExecuting = runningScenario === scenario.code;
              const isSelected = activeRun?.scenarioCode === scenario.code;

              return (
                <div
                  key={scenario.code}
                  className="flex flex-col justify-between rounded-xl border p-4 transition-colors"
                  style={{
                    backgroundColor: "var(--ci-card)",
                    borderColor: isSelected
                      ? "var(--ci-accent)"
                      : "var(--ci-border)",
                  }}
                >
                  <div>
                    <h3
                      className="text-sm font-semibold"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {scenario.name}
                    </h3>
                    <p
                      className="mt-1.5 text-xs leading-relaxed"
                      style={{ color: "var(--ci-text-secondary)" }}
                    >
                      {scenario.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={runningScenario !== null}
                    onClick={() => void handleRunScenario(scenario.code)}
                    className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-55 cursor-pointer"
                    style={{ backgroundColor: "var(--ci-accent)" }}
                  >
                    {isExecuting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    <span>Run Simulation</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION 2 — SIMULATION RESULTS */}
        <section
          aria-label="Simulation Results"
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                className="text-base font-semibold"
                style={{ color: "var(--ci-text)" }}
              >
                Simulation Results
              </h2>
              <p
                className="text-xs"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                Outcome from the most recent or selected simulation run.
              </p>
            </div>
            {activeRun ? (
              <span
                className="rounded-md px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: "var(--ci-accent-soft)",
                  color: "var(--ci-accent)",
                }}
              >
                Simulated
              </span>
            ) : null}
          </div>

          {/* API Failure Error Alert with Retry */}
          {runError ? (
            <div
              role="alert"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/50 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{runError.message}</span>
              </div>
              <button
                type="button"
                disabled={runningScenario !== null}
                onClick={() => void handleRunScenario(runError.scenarioCode)}
                className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            </div>
          ) : null}

          {/* Active Running Indicator */}
          {runningScenario ? (
            <div
              className="mt-4 flex items-center gap-3 rounded-xl border px-4 py-6"
              style={{
                backgroundColor: "var(--ci-subtle)",
                borderColor: "var(--ci-border)",
              }}
            >
              <Loader2
                className="h-5 w-5 animate-spin"
                style={{ color: "var(--ci-accent)" }}
              />
              <div>
                <p
                  className="text-sm font-semibold"
                  style={{ color: "var(--ci-text)" }}
                >
                  Running simulation…
                </p>
                <p
                  className="text-xs"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  Evaluating synthetic activity against live fraud detection
                  checks.
                </p>
              </div>
            </div>
          ) : !activeRun ? (
            <div
              className="mt-4 flex flex-col items-center justify-center rounded-xl border px-6 py-10 text-center"
              style={{
                backgroundColor: "var(--ci-subtle)",
                borderColor: "var(--ci-border)",
              }}
            >
              <ShieldCheck
                className="h-6 w-6"
                style={{ color: "var(--ci-accent)" }}
              />
              <p
                className="mt-2.5 text-sm font-medium"
                style={{ color: "var(--ci-text)" }}
              >
                Select a scenario above and click Run Simulation to test
                detection.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className="font-semibold"
                  style={{ color: "var(--ci-text)" }}
                >
                  {activeRun.scenarioName}
                </span>
                <span
                  className="inline-flex items-center gap-1"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>{formatRunDateTime(activeRun.createdAt)}</span>
                </span>
              </div>

              {/* Three Top Outcome Cards: Detection Result, Risk Score, Alerts Generated */}
              <div className="grid gap-3 sm:grid-cols-3">
                {/* 1. Detection Result */}
                <div
                  className="rounded-xl border p-4"
                  style={{
                    backgroundColor: "var(--ci-subtle)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <p
                    className="text-xs font-medium"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    Detection Result
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-bold"
                      style={{
                        backgroundColor: getOutcomeBadgeColors(
                          activeRun.detectionResult,
                        ).bg,
                        color: getOutcomeBadgeColors(activeRun.detectionResult)
                          .text,
                      }}
                    >
                      {activeRun.detectionResult === "Not Detected" ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <ShieldAlert className="h-4 w-4" />
                      )}
                      <span>{activeRun.detectionResult}</span>
                    </span>
                  </div>
                </div>

                {/* 2. Risk Score */}
                <div
                  className="rounded-xl border p-4"
                  style={{
                    backgroundColor: "var(--ci-subtle)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <p
                    className="text-xs font-medium"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    Risk Score
                  </p>
                  <div className="mt-2 flex items-baseline gap-2.5">
                    <span
                      className="text-2xl font-bold tracking-tight"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {activeRun.riskScore} / 100
                    </span>
                    <span
                      className="rounded-md px-2 py-0.5 text-xs font-semibold"
                      style={{
                        backgroundColor: getRiskBandColors(activeRun.riskBand)
                          .bg,
                        color: getRiskBandColors(activeRun.riskBand).text,
                      }}
                    >
                      {activeRun.riskBand}
                    </span>
                  </div>
                </div>

                {/* 3. Alerts Generated */}
                <div
                  className="rounded-xl border p-4"
                  style={{
                    backgroundColor: "var(--ci-subtle)",
                    borderColor: "var(--ci-border)",
                  }}
                >
                  <p
                    className="text-xs font-medium"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    Alerts Generated
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <Bell
                      className="h-4 w-4"
                      style={{ color: "var(--ci-accent)" }}
                    />
                    <span
                      className="text-2xl font-bold tracking-tight"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {activeRun.alertsGenerated}
                    </span>
                  </div>
                  <p
                    className="mt-1 text-xs"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    {activeRun.alertSummary}
                  </p>
                </div>
              </div>

              {/* 4. Detected Suspicious Activities */}
              <div
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: "var(--ci-subtle)",
                  borderColor: "var(--ci-border)",
                }}
              >
                <h3
                  className="text-xs font-semibold uppercase tracking-wide"
                  style={{ color: "var(--ci-text-secondary)" }}
                >
                  Detected Suspicious Activities
                </h3>
                {activeRun.suspiciousActivities.length === 0 ? (
                  <p
                    className="mt-2 text-xs"
                    style={{ color: "var(--ci-text-secondary)" }}
                  >
                    No suspicious activities were flagged during this run.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {activeRun.suspiciousActivities.map((finding, index) => (
                      <li
                        key={index}
                        className="flex items-start gap-2 text-xs leading-relaxed"
                        style={{ color: "var(--ci-text)" }}
                      >
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: "var(--ci-accent)" }}
                        />
                        <span>{finding}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>

        {/* SECTION 3 — SIMULATION HISTORY */}
        <section
          aria-label="Simulation History"
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--ci-card)",
            borderColor: "var(--ci-border)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                className="text-base font-semibold"
                style={{ color: "var(--ci-text)" }}
              >
                Simulation History
              </h2>
              <p
                className="text-xs"
                style={{ color: "var(--ci-text-secondary)" }}
              >
                Click any past run to view its full results above.
              </p>
            </div>
            <button
              type="button"
              disabled={loadingHistory}
              onClick={() => setHistoryTick((n) => n + 1)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-opacity hover:opacity-85 disabled:opacity-50 cursor-pointer"
              style={{
                backgroundColor: "var(--ci-bg)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text)",
              }}
            >
              <RefreshCw
                className={
                  loadingHistory
                    ? "h-3.5 w-3.5 animate-spin"
                    : "h-3.5 w-3.5"
                }
              />
              <span>Refresh</span>
            </button>
          </div>

          {historyError ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-400/50 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
              <span>{historyError}</span>
              <button
                type="button"
                onClick={() => setHistoryTick((n) => n + 1)}
                className="font-semibold underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : loadingHistory && runs.length === 0 ? (
            <div className="mt-4 space-y-2">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-11 animate-pulse rounded-lg border"
                  style={{
                    backgroundColor: "var(--ci-subtle)",
                    borderColor: "var(--ci-border)",
                  }}
                />
              ))}
            </div>
          ) : runs.length === 0 ? (
            <div
              className="mt-4 rounded-xl border px-4 py-8 text-center text-xs"
              style={{
                backgroundColor: "var(--ci-subtle)",
                borderColor: "var(--ci-border)",
                color: "var(--ci-text-secondary)",
              }}
            >
              No simulations have been run yet.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      borderColor: "var(--ci-border)",
                      color: "var(--ci-text-secondary)",
                    }}
                  >
                    <th className="py-2.5 pr-4 font-semibold">Scenario Name</th>
                    <th className="py-2.5 pr-4 font-semibold">Date and Time</th>
                    <th className="py-2.5 pr-4 font-semibold">
                      Detection Result
                    </th>
                    <th className="py-2.5 pr-4 font-semibold">Risk Score</th>
                    <th className="py-2.5 font-semibold">Alerts Generated</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((run) => {
                    const isSelected = activeRun?.id === run.id;
                    const outcomeColors = getOutcomeBadgeColors(
                      run.detectionResult,
                    );
                    return (
                      <tr
                        key={run.id}
                        tabIndex={0}
                        onClick={() => {
                          setRunError(null);
                          setSelectedRunId(run.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setRunError(null);
                            setSelectedRunId(run.id);
                          }
                        }}
                        className="border-b transition-colors cursor-pointer"
                        style={{
                          borderColor: "var(--ci-border)",
                          backgroundColor: isSelected
                            ? "var(--ci-accent-soft)"
                            : "transparent",
                        }}
                      >
                        <td
                          className="py-3 pr-4 font-semibold"
                          style={{ color: "var(--ci-text)" }}
                        >
                          {run.scenarioName}
                        </td>
                        <td
                          className="py-3 pr-4"
                          style={{ color: "var(--ci-text-secondary)" }}
                        >
                          {formatRunDateTime(run.createdAt)}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className="inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold"
                            style={{
                              backgroundColor: outcomeColors.bg,
                              color: outcomeColors.text,
                            }}
                          >
                            {run.detectionResult}
                          </span>
                        </td>
                        <td
                          className="py-3 pr-4 font-semibold"
                          style={{ color: "var(--ci-text)" }}
                        >
                          {run.riskScore} / 100
                        </td>
                        <td
                          className="py-3 font-medium"
                          style={{ color: "var(--ci-text)" }}
                        >
                          {run.alertsGenerated}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
