"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  Fingerprint,
  GitFork,
  LayoutDashboard,
  Network,
  Play,
  Scale,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCircle,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getNavigationForRole } from "@/config/navigation";
import { useAuth } from "@/features/auth";
import { cn } from "@/lib/utils";
import type { NavigationItem } from "@/types/navigation";

const ICON_MAP: Record<
  NavigationItem["icon"],
  React.ComponentType<{ className?: string }>
> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  bell: Bell,
  "bar-chart-3": BarChart3,
  fingerprint: Fingerprint,
  network: Network,
  settings: Settings,
  "user-circle": UserCircle,
  "shield-alert": ShieldAlert,
  "git-fork": GitFork,
  bot: Bot,
  play: Play,
  scale: Scale,
  activity: Activity,
};

interface SidebarProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}

export function Sidebar({
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const items = getNavigationForRole(user.role);

  const sections: Array<{ key: NavigationItem["section"]; title: string }> = [
    { key: "core", title: "Monitoring" },
    { key: "modules", title: "Intelligence" },
    { key: "account", title: "System" },
  ];

  return (
    <aside
      className={cn(
        "flex h-full flex-col border-r border-rp-border bg-rp-sidebar transition-[width] duration-200",
        collapsed ? "w-16" : "w-64",
      )}
    >
      <div
        className={cn(
          "flex h-16 items-center border-b border-rp-border",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        <Link
          href="/dashboard"
          className="flex min-w-0 items-center gap-2.5"
          title="RiskPulse"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rp-primary/15 text-rp-primary ring-1 ring-rp-primary/30">
            <ShieldCheck className="h-5 w-5" />
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-rp-text">
                RiskPulse
              </p>
              <p className="truncate text-[11px] text-rp-text-secondary">
                Risk Operations
              </p>
            </div>
          ) : null}
        </Link>

        {onToggleCollapse && !collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="rounded-md p-1.5 text-rp-text-muted transition-colors hover:bg-rp-card hover:text-rp-text"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <nav
        className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4"
        aria-label="Primary Navigation"
      >
        {sections.map((section) => {
          const sectionItems = items.filter(
            (item) => item.section === section.key,
          );
          if (sectionItems.length === 0) return null;

          return (
            <div key={section.key} className="space-y-1">
              {!collapsed ? (
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-rp-text-muted">
                  {section.title}
                </p>
              ) : null}
              <div className="space-y-0.5">
                {sectionItems.map((item) => {
                  const Icon = ICON_MAP[item.icon];
                  const isActive =
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "flex items-center rounded-lg text-sm font-medium transition-colors",
                        collapsed
                          ? "justify-center p-2.5"
                          : "justify-between px-2.5 py-2",
                        isActive
                          ? "bg-rp-primary/15 text-white ring-1 ring-rp-primary/35"
                          : "text-rp-text-secondary hover:bg-rp-card hover:text-rp-text",
                      )}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isActive ? "text-rp-primary" : "text-rp-text-muted",
                          )}
                        />
                        {!collapsed ? (
                          <span className="truncate">{item.label}</span>
                        ) : null}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-rp-border p-3">
        {collapsed && onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="flex w-full items-center justify-center rounded-lg border border-rp-border bg-rp-card/70 p-2 text-rp-text-secondary hover:text-rp-text"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : (
          <div className="rounded-lg border border-rp-border bg-rp-card/70 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-medium text-rp-text">
                {user.name}
              </span>
              <Badge variant="default" className="shrink-0 text-[10px]">
                {user.role}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-rp-text-secondary">
              {user.email}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
