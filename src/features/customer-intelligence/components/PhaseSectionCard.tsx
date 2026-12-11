import * as React from "react";
import { LockKeyhole, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface PhaseSectionCardProps {
  title: string;
  phaseLabel: string;
  description: string;
  plannedFeatures: string[];
  securityBoundaries: string[];
  backendDependencies: string[];
}

export function PhaseSectionCard({
  title,
  phaseLabel,
  description,
  plannedFeatures,
  securityBoundaries,
  backendDependencies,
}: PhaseSectionCardProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-rp-primary" />
              <span>{title}</span>
            </CardTitle>
            <Badge variant="default">{phaseLabel}</Badge>
          </div>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-rp-text-muted">
            Scheduled Capabilities
          </p>
          <ul className="space-y-2 text-sm text-rp-text-secondary">
            {plannedFeatures.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rp-primary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LockKeyhole className="h-4 w-4 text-rp-success" />
            <span>Security Rules &amp; Backend Dependencies</span>
          </CardTitle>
          <CardDescription>
            Deferred until this phase is explicitly approved
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-rp-text-muted">
              Security &amp; Privacy Guardrails
            </p>
            <ul className="space-y-1.5 text-xs text-rp-text-secondary">
              {securityBoundaries.map((rule) => (
                <li key={rule} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rp-success" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-rp-border bg-rp-sidebar/70 p-3">
            <p className="mb-1 text-xs font-medium text-rp-text">
              Proposed Person 2 Endpoints (Awaiting Contract)
            </p>
            <ul className="space-y-1 font-mono text-[11px] text-rp-text-secondary">
              {backendDependencies.map((dep) => (
                <li key={dep}>{dep}</li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
