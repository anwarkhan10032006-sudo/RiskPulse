"use client";

import * as React from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Info,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { RiskBadge } from "@/components/shared/RiskBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiClient } from "@/services/api/client";
import { mapRiskLevel } from "@/services/api/riskpulse";

interface ScenarioDescriptor {
  code: string;
  name: string;
  description: string;
  expectedSignals: string[];
  syntheticLabel: string;
}

interface SimulationStep {
  stepOrder: number;
  label: string;
  transactionId: string;
  amount: number;
  currency: string;
  channel: string;
  status: string;
  riskScore: number;
  riskLevel: string;
  alertGenerated: boolean;
  triggeredSignals: Array<{
    code: string;
    ruleTriggered?: string;
    points: number;
    description: string;
  }>;
  timestamp: string;
}

interface SimulationExecutionResult {
  run: {
    id: string;
    scenarioCode: string;
    scenarioName: string;
    eventsInjected: number;
    peakRiskScore: number;
    alertsGenerated: number;
    createdAt: string;
  };
  steps: SimulationStep[];
  relatedAccountIds: string[];
  relatedDeviceLabels: string[];
  summary: {
    scenarioCode: string;
    scenarioName: string;
    eventsInjected: number;
    peakRiskScore: number;
    alertsGenerated: number;
    triggeredRuleCodes: string[];
    isolationNote: string;
  };
}

interface HistoricalRun {
  id: string;
  scenarioCode: string;
  scenarioName: string;
  eventsInjected: number;
  peakRiskScore: number;
  alertsGenerated: number;
  triggeredRules: string[];
  createdAt: string;
}

export function AttackSimulatorView() {
  const [scenarios, setScenarios] = React.useState<ScenarioDescriptor[]>([]);
  const [runs, setRuns] = React.useState<HistoricalRun[]>([]);
  const [selectedScenario, setSelectedScenario] = React.useState<string>(
    "ACCOUNT_TAKEOVER",
  );
  const [execution, setExecution] =
    React.useState<SimulationExecutionResult | null>(null);
  const [activeStepIdx, setActiveStepIdx] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);

  const [loading, setLoading] = React.useState(true);
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const loadScenarios = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<{
        scenarios: ScenarioDescriptor[];
        runs: HistoricalRun[];
      }>("/simulator/scenarios");
      setScenarios(res.data.scenarios);
      setRuns(res.data.runs);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Fraud Attack Simulator scenarios.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void apiClient
      .get<{
        scenarios: ScenarioDescriptor[];
        runs: HistoricalRun[];
      }>("/simulator/scenarios")
      .then((res) => {
        if (!active) return;
        setScenarios(res.data.scenarios);
        setRuns(res.data.runs);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load Fraud Attack Simulator scenarios.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (!playing || !execution || execution.steps.length === 0) return;
    const timer = setInterval(() => {
      setActiveStepIdx((prev) => {
        if (prev >= execution.steps.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1100);
    return () => clearInterval(timer);
  }, [playing, execution]);

  const handleRunScenario = async (code: string) => {
    setSelectedScenario(code);
    setRunning(true);
    setError(null);
    setPlaying(false);
    try {
      const res = await apiClient.post<SimulationExecutionResult>(
        "/simulator/run",
        { scenarioCode: code },
      );
      setExecution(res.data);
      setActiveStepIdx(res.data.steps.length - 1);
      setRuns((prev) => [
        {
          id: res.data.run.id,
          scenarioCode: res.data.run.scenarioCode,
          scenarioName: res.data.run.scenarioName,
          eventsInjected: res.data.run.eventsInjected,
          peakRiskScore: res.data.run.peakRiskScore,
          alertsGenerated: res.data.run.alertsGenerated,
          triggeredRules: res.data.summary.triggeredRuleCodes,
          createdAt: res.data.run.createdAt,
        },
        ...prev,
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Simulation failed on backend pipeline.",
      );
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return <LoadingState title="Loading Fraud Attack Simulator scenarios..." />;
  }

  if (error && scenarios.length === 0) {
    return <ErrorState message={error} onRetry={() => void loadScenarios()} />;
  }

  const activeStep = execution?.steps[activeStepIdx] ?? null;

  return (
    <div className="space-y-6">
      {/* Real Pipeline & Data Isolation Notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-rp-border bg-rp-sidebar/70 px-3.5 py-2.5 text-xs text-rp-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-rp-primary" />
        <span>
          Every scenario executes sequential events through the{" "}
          <strong className="text-rp-text">
            real RiskPulse `RULE_ENGINE_V2` scoring pipeline
          </strong>{" "}
          on dedicated `[SIMULATION]` tagged entities (`isSimulation=true`) so
          genuine customer statistics remain strictly isolated.
        </span>
      </div>

      {/* 6 Scenario Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {scenarios.map((sc) => {
          const isSelected = selectedScenario === sc.code;
          return (
            <Card
              key={sc.code}
              className={
                isSelected ? "border-rp-primary ring-1 ring-rp-primary/40" : ""
              }
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="warning">Synthetic Attack</Badge>
                  <span className="font-mono text-[10px] text-rp-text-muted">
                    {sc.code}
                  </span>
                </div>
                <CardTitle className="pt-1 text-sm">{sc.name}</CardTitle>
                <CardDescription className="text-xs">
                  {sc.description}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-2 text-xs">
                <div className="flex flex-wrap gap-1">
                  {sc.expectedSignals.map((sig) => (
                    <Badge key={sig} variant="neutral" className="text-[10px]">
                      {sig}
                    </Badge>
                  ))}
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  disabled={running}
                  onClick={() => void handleRunScenario(sc.code)}
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>
                    {running && isSelected
                      ? "Executing Real Pipeline..."
                      : "Simulate & Score"}
                  </span>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rp-critical/40 bg-rp-critical/10 px-4 py-2.5 text-xs text-rp-critical"
        >
          {error}
        </div>
      ) : null}

      {/* Replay & Pipeline Detection Results */}
      {execution ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="border-b border-rp-border pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Activity className="h-4 w-4 text-rp-primary" />
                    <span>
                      Sequential Risk Progression — {execution.summary.scenarioName}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    Peak Score: {execution.summary.peakRiskScore}/100 ·{" "}
                    {execution.summary.alertsGenerated} alert(s) generated across{" "}
                    {execution.summary.eventsInjected} pipeline events
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (!playing && activeStepIdx >= execution.steps.length - 1) {
                        setActiveStepIdx(0);
                      }
                      setPlaying((p) => !p);
                    }}
                  >
                    {playing ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>Replay Steps</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={execution.steps.slice(0, activeStepIdx + 1).map((s) => ({
                      step: `Step ${s.stepOrder}`,
                      score: s.riskScore,
                    }))}
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid stroke="#26354B" strokeDasharray="3 3" />
                    <XAxis dataKey="step" stroke="#94A3B8" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#172338",
                        borderColor: "#26354B",
                        borderRadius: 8,
                        color: "#F8FAFC",
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke="#EF4444"
                      fill="#EF4444"
                      fillOpacity={0.22}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2">
                {execution.steps.map((step, idx) => (
                  <button
                    key={step.transactionId}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setActiveStepIdx(idx);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      idx === activeStepIdx
                        ? "border-rp-primary bg-rp-primary/10"
                        : "border-rp-border bg-rp-sidebar/60 hover:border-rp-primary/40"
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-rp-text">
                        Step {step.stepOrder}: {step.label}
                      </p>
                      <p className="font-mono text-[11px] text-rp-text-secondary">
                        {step.currency} {step.amount.toLocaleString()} ·{" "}
                        {step.channel} · {step.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <RiskBadge
                        level={mapRiskLevel(step.riskLevel)}
                        score={step.riskScore}
                      />
                      <ChevronRight className="h-3.5 w-3.5 text-rp-text-muted" />
                    </div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="border-b border-rp-border pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <ShieldAlert className="h-4 w-4 text-rp-warning" />
                <span>Step Detection Evidence &amp; Topology</span>
              </CardTitle>
              <CardDescription>
                {activeStep
                  ? `Inspecting Step ${activeStep.stepOrder} (${activeStep.transactionId})`
                  : "Select a step to inspect triggered rules"}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pt-4 text-xs">
              {activeStep ? (
                <>
                  <div className="flex items-center justify-between rounded-lg border border-rp-border bg-rp-sidebar/60 p-3">
                    <div>
                      <p className="text-rp-text-secondary">Pipeline Outcome</p>
                      <p className="mt-0.5 font-semibold text-rp-text">
                        {activeStep.status}{" "}
                        {activeStep.alertGenerated
                          ? "· Alert Triggered"
                          : "· No Alert"}
                      </p>
                    </div>
                    <RiskBadge
                      level={mapRiskLevel(activeStep.riskLevel)}
                      score={activeStep.riskScore}
                    />
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                      Rules Triggered ({activeStep.triggeredSignals.length})
                    </p>
                    {activeStep.triggeredSignals.length === 0 ? (
                      <div className="flex items-center gap-1.5 rounded border border-rp-border bg-rp-sidebar/50 p-2.5 text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Normal baseline step — 0 anomalous rules triggered.</span>
                      </div>
                    ) : (
                      activeStep.triggeredSignals.map((sig, i) => (
                        <div
                          key={`${sig.code}-${i}`}
                          className="rounded-md border border-rp-border bg-rp-sidebar/60 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-rp-text">
                              {sig.ruleTriggered ?? sig.code}
                            </span>
                            <Badge variant="warning">+{sig.points} pts</Badge>
                          </div>
                          <p className="mt-1 text-rp-text-secondary">
                            {sig.description}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : null}

              <div className="space-y-2 border-t border-rp-border pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rp-text-secondary">
                  Isolated Simulation Accounts &amp; Devices
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {execution.relatedAccountIds.map((acc) => (
                    <Badge key={acc} variant="neutral" className="font-mono">
                      {acc}
                    </Badge>
                  ))}
                  {execution.relatedDeviceLabels.map((dev) => (
                    <Badge key={dev} variant="info">
                      {dev}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Cross-Scenario Detection Outcome Comparison Table */}
      <Card>
        <CardHeader className="border-b border-rp-border pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <AlertTriangle className="h-4 w-4 text-rp-primary" />
                <span>Scenario Detection Outcome Comparison ({runs.length})</span>
              </CardTitle>
              <CardDescription>
                Historical real-pipeline runs comparing peak scores, alerts, and
                rules fired
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadScenarios()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-4 text-xs">
          {runs.length === 0 ? (
            <p className="text-rp-text-secondary">
              No simulation runs recorded yet. Click any scenario above to
              exercise the real RiskPulse pipeline.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-rp-border text-[11px] uppercase text-rp-text-secondary">
                    <th className="pb-2 pr-4">Scenario</th>
                    <th className="pb-2 pr-4">Events</th>
                    <th className="pb-2 pr-4">Peak Score</th>
                    <th className="pb-2 pr-4">Alerts</th>
                    <th className="pb-2 pr-4">Rules Triggered</th>
                    <th className="pb-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rp-border/60">
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-4 font-medium text-rp-text">
                        {r.scenarioName}
                      </td>
                      <td className="py-2 pr-4">{r.eventsInjected}</td>
                      <td className="py-2 pr-4">
                        <RiskBadge
                          level={
                            r.peakRiskScore >= 80
                              ? "critical"
                              : r.peakRiskScore >= 60
                                ? "high"
                                : "medium"
                          }
                          score={Math.round(r.peakRiskScore)}
                        />
                      </td>
                      <td className="py-2 pr-4">{r.alertsGenerated}</td>
                      <td className="py-2 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {(Array.isArray(r.triggeredRules)
                            ? r.triggeredRules
                            : []
                          )
                            .slice(0, 4)
                            .map((rule) => (
                              <Badge
                                key={rule}
                                variant="neutral"
                                className="text-[10px]"
                              >
                                {rule}
                              </Badge>
                            ))}
                        </div>
                      </td>
                      <td className="py-2 text-rp-text-muted">
                        {new Date(r.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
