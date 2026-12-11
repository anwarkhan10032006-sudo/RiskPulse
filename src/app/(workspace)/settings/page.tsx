"use client";

import * as React from "react";
import { Bell, CheckCircle2, Lock, Sliders } from "lucide-react";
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
import { useAuth } from "@/contexts/AuthContext";
import { MODULE_INTEGRATION_POINTS } from "@/data/mock/integrations";

export default function SettingsPage() {
  const {
    user,
    notificationPrefs,
    appPrefs,
    updateNotificationPrefs,
    updateAppPrefs,
  } = useAuth();
  const [savedNotice, setSavedNotice] = React.useState(false);

  function notifySaved() {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure alert routing preferences, table density, and role-scoped system options."
        badge={<Badge variant="default">{user.role}</Badge>}
        actions={
          savedNotice ? (
            <Badge variant="success" className="gap-1.5 py-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Preferences Saved</span>
            </Badge>
          ) : null
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-rp-primary" />
              <span>Notification Preferences</span>
            </CardTitle>
            <CardDescription>
              Choose which alert priority tiers trigger notifications in your console
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {(
              [
                ["criticalAlerts", "Critical Risk Alerts (Priority 1)"],
                ["highAlerts", "High Risk Alerts"],
                ["mediumAlerts", "Medium Risk Alerts"],
                ["lowAlerts", "Low Risk / Baseline Alerts"],
                ["emailDigest", "Daily Risk Summary Email Digest"],
                ["realtimeBrowserBanner", "Real-Time Alert Banner (when WS active)"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-rp-border bg-rp-sidebar/60 px-3.5 py-2.5"
              >
                <span className="text-xs font-medium text-rp-text">{label}</span>
                <input
                  type="checkbox"
                  checked={notificationPrefs[key]}
                  onChange={(e) => {
                    updateNotificationPrefs({
                      ...notificationPrefs,
                      [key]: e.target.checked,
                    });
                    notifySaved();
                  }}
                  className="h-4 w-4 accent-rp-primary"
                />
              </label>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-rp-primary" />
              <span>Application Preferences</span>
            </CardTitle>
            <CardDescription>
              Customize RiskPulse workspace density and indicator badges
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <p className="font-medium text-rp-text">Customer Table Density</p>
              <div className="grid grid-cols-2 gap-2">
                {(["comfortable", "compact"] as const).map((density) => (
                  <Button
                    key={density}
                    type="button"
                    size="sm"
                    variant={
                      appPrefs.tableDensity === density ? "default" : "outline"
                    }
                    onClick={() => {
                      updateAppPrefs({ ...appPrefs, tableDensity: density });
                      notifySaved();
                    }}
                    className="capitalize"
                  >
                    {density}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="refresh-interval" className="font-medium text-rp-text">
                Telemetry Auto-Refresh Interval
              </label>
              <select
                id="refresh-interval"
                value={appPrefs.autoRefreshSeconds}
                onChange={(e) => {
                  updateAppPrefs({
                    ...appPrefs,
                    autoRefreshSeconds: Number(e.target.value) as 0 | 30 | 60,
                  });
                  notifySaved();
                }}
                className="flex h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-3 text-sm text-rp-text"
              >
                <option value={30}>Every 30 seconds</option>
                <option value={60}>Every 60 seconds</option>
                <option value={0}>Manual refresh only</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-rp-border bg-rp-sidebar/60 px-3.5 py-2.5">
              <span className="font-medium text-rp-text">
                Display Synthetic Demo Data Badges
              </span>
              <input
                type="checkbox"
                checked={appPrefs.showSyntheticBadges}
                onChange={(e) => {
                  updateAppPrefs({
                    ...appPrefs,
                    showSyntheticBadges: e.target.checked,
                  });
                  notifySaved();
                }}
                className="h-4 w-4 accent-rp-primary"
              />
            </label>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-rp-primary" />
            <span>Platform Integration Governance (Admin View)</span>
          </CardTitle>
          <CardDescription>
            Module ownership & backend connectivity status across RiskPulse teams
          </CardDescription>
        </CardHeader>
        <CardContent>
          {user.role !== "Admin" ? (
            <div className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-4 text-xs text-rp-text-secondary">
              Administrative integration controls are visible only when signed in
              with the <strong className="text-rp-text">Admin</strong> role.
              Authoritative enforcement is handled by Person 2&apos;s backend.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {MODULE_INTEGRATION_POINTS.map((mod) => (
                <div
                  key={mod.id}
                  className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-rp-text">{mod.owner}</span>
                    <Badge variant="neutral">{mod.status.replace("_", " ")}</Badge>
                  </div>
                  <p className="mt-1 font-medium text-rp-text">{mod.name}</p>
                  <p className="mt-1 font-mono text-[11px] text-rp-primary">
                    {mod.expectedApiPrefix}
                  </p>
                  <p className="mt-2 text-rp-text-secondary">{mod.notes}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
