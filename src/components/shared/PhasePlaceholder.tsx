import Link from "next/link";
import { ArrowRight, Layers } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface PhasePlaceholderProps {
  title: string;
  description: string;
  phaseLabel: string;
  ownerLabel: string;
  plannedCapabilities: string[];
  dependencyNote: string;
  nextHref?: string;
  nextLabel?: string;
}

export function PhasePlaceholder({
  title,
  description,
  phaseLabel,
  ownerLabel,
  plannedCapabilities,
  dependencyNote,
  nextHref,
  nextLabel,
}: PhasePlaceholderProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        badge={<Badge variant="default">{phaseLabel}</Badge>}
        actions={
          nextHref && nextLabel ? (
            <Button asChild variant="secondary" size="sm">
              <Link href={nextHref}>
                <span>{nextLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-rp-primary" />
              <span>Planned Module Scope</span>
            </CardTitle>
            <CardDescription>Owned by {ownerLabel}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm text-rp-text-secondary">
              {plannedCapabilities.map((item) => (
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
            <CardTitle>Integration & Readiness Status</CardTitle>
            <CardDescription>
              Phase 1 route shell verified within the shared RiskPulse layout
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-rp-text-secondary">
            <p>{dependencyNote}</p>
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/70 p-3 text-xs text-rp-text-muted">
              No synthetic or unverified production metrics are displayed in this
              Phase 1 foundation route.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
