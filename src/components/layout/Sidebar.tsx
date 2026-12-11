"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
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
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import type { NavigationItem } from "@/types/navigation";

const ICON_MAP: Record<NavigationItem["icon"], React.ComponentType<{ className?: string }>> = {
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
  onNavigate?: () => void;
}

export function Sidebar({ onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const items = getNavigationForRole(user.role);

  const sections: Array<{ key: NavigationItem["section"]; title: string }> = [
    { key: "core", title: "Core Monitoring" },
    { key: "modules", title: "Intelligence Modules" },
    { key: "account", title: "Account & System" },
  ];

  return (
    <aside className="flex h-full w-64 flex-col border-r border-rp-border bg-rp-sidebar">
      <div className="flex h-16 items-center gap-3 border-b border-rp-border px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rp-primary/15 text-rp-primary ring-1 ring-rp-primary/30">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold tracking-tight text-rp-text">
            RiskPulse
          </p>
          <p className="text-[11px] text-rp-text-secondary">
            Fraud Risk Console
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Primary Navigation">
        {sections.map((section) => {
          const sectionItems = items.filter((item) => item.section === section.key);
          if (sectionItems.length === 0) return null;

          return (
            <div key={section.key} className="space-y-1.5">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-rp-text-muted">
                {section.title}
              </p>
              <div className="space-y-1">
                {sectionItems.map((item) => {
                  const Icon = ICON_MAP[item.icon];
                  const isActive =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);

                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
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
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badgeText ? (
                        <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">
                          {item.badgeText}
                        </Badge>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-rp-border p-4">
        <div className="rounded-lg border border-rp-border bg-rp-card/70 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-rp-text">{user.name}</span>
            <Badge variant="default" className="text-[10px]">
              {user.role}
            </Badge>
          </div>
          <p className="mt-1 truncate text-[11px] text-rp-text-secondary">
            {user.department ?? "Risk Operations"}
          </p>
        </div>
      </div>
    </aside>
  );
}
