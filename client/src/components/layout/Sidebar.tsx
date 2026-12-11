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
    { key: "core", title: "Overview" },
    { key: "modules", title: "Protection" },
    { key: "account", title: "Account" },
  ];

  return (
    <aside
      className={cn(
        "flex h-full flex-col overflow-hidden border-r border-slate-800/80 bg-gradient-to-b from-[#0F172A] via-[#131B36] to-[#1E1B4B] text-slate-200 transition-[width] duration-200",
        collapsed ? "w-16" : "w-64",
      )}
    >
      <div
        className={cn(
          "flex h-16 items-center border-b border-white/10",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        <Link
          href="/dashboard"
          className="flex min-w-0 items-center gap-2.5"
          title="RiskPulse"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-white">
                RiskPulse
              </p>
              <p className="truncate text-[11px] text-slate-400">
                Fraud Protection
              </p>
            </div>
          ) : null}
        </Link>

        {onToggleCollapse && !collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <nav
        className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-white/15"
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
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400/80">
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
                        "flex items-center rounded-xl text-sm font-medium transition-all",
                        collapsed
                          ? "justify-center p-2.5"
                          : "justify-between px-3 py-2",
                        isActive
                          ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-sm"
                          : "text-slate-300 hover:bg-white/8 hover:text-white",
                      )}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isActive ? "text-white" : "text-slate-400",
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

      <div className="border-t border-white/10 p-3">
        {collapsed && onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="flex w-full items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : (
          <div className="flex w-full items-center gap-2.5 overflow-hidden rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/30 text-xs font-semibold text-indigo-200 ring-1 ring-indigo-400/40">
              {user.avatarInitials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-slate-400">{user.role}</p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
