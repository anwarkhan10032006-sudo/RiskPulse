"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Pause,
  Play,
  RefreshCw,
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
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { fetchAttackReplay } from "../../services/investigationApi";
import type { AttackReplayTimeline } from "../../types";

interface AttackReplayViewProps {
  initialCustomerId?: string;
  initialInvestigationId?: string;
  onOpenCase?: (caseId: string) => void;
}

export function AttackReplayView({
  initialCustomerId,
  initialInvestigationId,
  onOpenCase,
}: AttackReplayViewProps) {
  const defaultSubject = initialCustomerId || initialInvestigationId || "CASE-2026-041";
  const [subjectInput, setSubjectInput] = React.useState(defaultSubject);
  const [activeSubject, setActiveSubject] = React.useState(defaultSubject);

  const [timeline, setTimeline] = React.useState<AttackReplayTimeline | null>(
    null,
  );
  const [activeStepIndex, setActiveStepIndex] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    void fetchAttackReplay(activeSubject)
      .then((res) => {
        if (!active) return;
        setTimeline(res);
        setActiveStepIndex(0);
        setPlaying(false);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to reconstruct incident timeline.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSubject, refreshTick]);

  const totalSteps = timeline?.events.length ?? 0;

  React.useEffect(() => {
    if (!playing || totalSteps === 0) return;
    const timer = setInterval(() => {
      setActiveStepIndex((prev) => {
        if (prev >= totalSteps - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1400);
    return () => clearInterval(timer);
  }, [playing, totalSteps]);

  const handleLoad = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = subjectInput.trim();
    if (!trimmed) return;
    setLoading(true);
    setActiveSubject(trimmed);
  };

  const activeEvent = timeline?.events[activeStepIndex] ?? null;

  const chartData = React.useMemo(
    () =>
      (timeline?.events ?? []).map((ev) => ({
        step: `Step ${ev.stepOrder}`,
        score: ev.cumulativeRiskScore,
        delta: ev.riskDelta,
      })),
    [timeline],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {timeline?.isSynthetic ? <SyntheticDataBadge /> : null}
          <Badge variant="neutral" className="gap-1.5">
            <Clock className="h-3 w-3 text-rp-primary" />
            <span>Subject: {activeSubject}</span>
          </Badge>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setLoading(true);
            setRefreshTick((t) => t + 1);
          }}
          disabled={loading}
        >
          <RefreshCw
            className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"}
          />
          <span>Reload Timeline</span>
        </Button>
      </div>

      <Card>
        <CardContent className="pt-5">
          <form onSubmit={handleLoad} className="flex flex-wrap gap-2">
            <Input
              value={subjectInput}
              onChange={(e) => setSubjectInput(e.target.value)}
              placeholder="Customer ID or Case ID..."
              aria-label="Customer or Case ID for attack replay"
              className="max-w-sm"
            />
            <Button type="submit" size="sm" disabled={loading}>
              Reconstruct Timeline
            </Button>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState
          title="Reconstructing chronological timeline..."
          description="Ordering transaction, behavioural, and alert records."
        />
      ) : error ? (
        <ErrorState
          title="Unable to load attack replay"
          message={error}
          onRetry={() => {
            setLoading(true);
            setRefreshTick((t) => t + 1);
          }}
        />
      ) : !timeline || timeline.events.length === 0 ? (
        <EmptyState
          title="No timeline events available"
          description="No transaction, behavioural, or alert records were found for this subject."
        />
      ) : (
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex flex-col gap-3 border-b border-rp-border sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">{timeline.title}</CardTitle>
                <CardDescription>
                  Step {activeStepIndex + 1} of {timeline.events.length} ·
                  Chronological risk progression
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={activeStepIndex <= 0}
                  onClick={() => setActiveStepIndex((i) => Math.max(0, i - 1))}
                  aria-label="Previous step"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  onClick={() => setPlaying((p) => !p)}
                  aria-label={playing ? "Pause replay" : "Play replay"}
                >
                  {playing ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>{playing ? "Pause" : "Play"}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={activeStepIndex >= timeline.events.length - 1}
                  onClick={() =>
                    setActiveStepIndex((i) =>
                      Math.min(timeline.events.length - 1, i + 1),
                    )
                  }
                  aria-label="Next step"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="h-52 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#26354B" />
                  <XAxis dataKey="step" stroke="#94A3B8" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111B2E",
                      borderColor: "#26354B",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    name="Cumulative Risk"
                    stroke="#8B5CF6"
                    fill="#8B5CF6"
                    fillOpacity={0.2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader className="border-b border-rp-border pb-3">
                <CardTitle className="text-sm">Chronological Events</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-4">
                {timeline.events.map((ev, idx) => {
                  const isCurrent = idx === activeStepIndex;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setActiveStepIndex(idx);
                      }}
                      className={
                        isCurrent
                          ? "w-full rounded-lg border border-rp-primary/60 bg-rp-primary/15 p-3 text-left text-xs"
                          : "w-full rounded-lg border border-rp-border bg-rp-sidebar/50 p-3 text-left text-xs hover:border-rp-primary/30"
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="neutral">Step {ev.stepOrder}</Badge>
                          <span className="font-mono font-semibold text-rp-text">
                            {ev.eventType}
                          </span>
                        </div>
                        <span className="text-[11px] text-rp-text-secondary">
                          {new Date(ev.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 text-rp-text-secondary">
                        {ev.description}
                      </p>
                    </button>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="border-b border-rp-border pb-3">
                <CardTitle className="text-sm">Selected Step Evidence</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4 text-xs">
                {activeEvent ? (
                  <>
                    <div className="flex items-center justify-between">
                      <Badge variant="info">{activeEvent.eventType}</Badge>
                      <Badge variant="warning">
                        Risk +{activeEvent.riskDelta} (Total:{" "}
                        {activeEvent.cumulativeRiskScore})
                      </Badge>
                    </div>
                    <p className="text-rp-text">{activeEvent.description}</p>
                    <div className="rounded-lg border border-rp-border bg-rp-sidebar/50 p-3 space-y-1 text-[11px] text-rp-text-secondary">
                      <p>
                        Record / Actor:{" "}
                        <span className="font-mono text-rp-text">
                          {activeEvent.actorId}
                        </span>
                      </p>
                      <p>
                        Evidence Source:{" "}
                        <span className="text-rp-text">
                          {activeEvent.evidenceSource ?? "Incident Event Stream"}
                        </span>
                      </p>
                      <p>
                        Timestamp:{" "}
                        <span className="text-rp-text">
                          {new Date(activeEvent.timestamp).toLocaleString()}
                        </span>
                      </p>
                    </div>
                    {onOpenCase ? (
                      <Button
                        size="sm"
                        onClick={() => onOpenCase(timeline.incidentId)}
                      >
                        Open Linked Case
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
