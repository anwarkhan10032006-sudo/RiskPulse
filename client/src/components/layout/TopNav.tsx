"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ROUTE_TITLES } from "@/config/navigation";
import { useAuth } from "@/features/auth";
import { shouldNotifyForAlert } from "@/features/settings/preferences";
import { apiClient } from "@/lib/apiClient";
import {
  connectAlertSocket,
  getRealtimeAlertStatus,
  type RealtimeStatusInfo,
} from "@/lib/socket";
import { cn } from "@/lib/utils";
import type { AlertItem } from "@/types/risk";

interface TopNavProps {
  onOpenMobileNav: () => void;
}

export function TopNav({ onOpenMobileNav }: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, notificationPrefs, logout } = useAuth();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [realtimeStatus, setRealtimeStatus] =
    React.useState<RealtimeStatusInfo>(() => getRealtimeAlertStatus());
  const [hasNewLiveAlert, setHasNewLiveAlert] = React.useState(false);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [unreadRefreshTick, setUnreadRefreshTick] = React.useState(0);
  const [liveToastAlert, setLiveToastAlert] = React.useState<AlertItem | null>(
    null,
  );
  const prefsRef = React.useRef(notificationPrefs);

  React.useEffect(() => {
    prefsRef.current = notificationPrefs;
  }, [notificationPrefs]);

  // Keep TopNav unread badge synced with real (non-simulation) OPEN alerts
  React.useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    void apiClient
      .get<{
        items: Array<{ id: string }>;
        pagination?: { total?: number };
      }>("/alerts", {
        params: { status: "OPEN", limit: 100 },
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        setUnreadCount(res.data.pagination?.total ?? res.data.items.length);
      })
      .catch(() => {
        // Keep last known count on transient network hiccup
      });
    return () => controller.abort();
  }, [isAuthenticated, unreadRefreshTick, pathname]);

  React.useEffect(() => {
    if (!isAuthenticated) return;
    const disconnect = connectAlertSocket({
      onStatusChange: setRealtimeStatus,
      onAlertCreated: (alert) => {
        setUnreadRefreshTick((n) => n + 1);
        if (!shouldNotifyForAlert(alert, prefsRef.current)) return;
        setHasNewLiveAlert(true);
        setLiveToastAlert(alert);
      },
      onAlertUpdated: () => {
        setUnreadRefreshTick((n) => n + 1);
      },
    });
    return () => disconnect();
  }, [isAuthenticated]);

  const displayedUnreadCount = isAuthenticated ? unreadCount : 0;
  const showLiveAlertDot =
    displayedUnreadCount === 0 &&
    hasNewLiveAlert &&
    notificationPrefs.realtimeBrowserBanner;
  const visibleLiveToast = notificationPrefs.realtimeBrowserBanner
    ? liveToastAlert
    : null;

  const baseSegment = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  const currentTitle =
    ROUTE_TITLES[pathname] ??
    (pathname.startsWith("/customers/") ? "Customer Profile" : undefined) ??
    ROUTE_TITLES[baseSegment] ??
    "RiskPulse";

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      router.push("/customers");
      return;
    }
    router.push(`/customers?search=${encodeURIComponent(trimmed)}`);
  }

  const isLive = realtimeStatus.state === "connected";
  const isError = realtimeStatus.state === "error";

  return (
    <header className="sticky top-0 z-30 border-b border-rp-border bg-rp-card/95 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="lg:hidden"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <h1 className="truncate text-base font-semibold tracking-tight text-rp-text">
            {currentTitle}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <form
            onSubmit={handleSearchSubmit}
            className="relative hidden w-56 md:block lg:w-64"
            role="search"
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-rp-text-muted" />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search customers..."
              aria-label="Search customers"
              className="h-9 bg-rp-bg pl-9 text-xs"
            />
          </form>

          <div className="hidden items-center gap-1.5 rounded-full border border-rp-border bg-rp-bg px-2.5 py-1 text-[11px] font-medium text-rp-text-secondary sm:inline-flex">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                isLive
                  ? "animate-pulse bg-emerald-500"
                  : isError
                    ? "bg-amber-500"
                    : "bg-slate-400",
              )}
            />
            <span>{isLive ? "Live" : isError ? "Connecting" : "Standby"}</span>
          </div>

          <Button
            asChild
            variant="outline"
            size="icon"
            aria-label="Open alerts"
            className="relative"
            onClick={() => {
              setHasNewLiveAlert(false);
              setLiveToastAlert(null);
            }}
          >
            <Link href="/notifications">
              <Bell className="h-4 w-4 text-rp-text-secondary" />
              {displayedUnreadCount > 0 ? (
                <span
                  aria-label={`${displayedUnreadCount} unread alerts`}
                  className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white"
                >
                  {displayedUnreadCount > 99 ? "99+" : displayedUnreadCount}
                </span>
              ) : showLiveAlertDot ? (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500" />
              ) : null}
            </Link>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2 px-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rp-primary/15 text-xs font-semibold text-rp-primary">
                  {user.avatarInitials}
                </span>
                <span className="hidden text-xs font-medium text-rp-text sm:inline">
                  {user.role}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-rp-text-muted" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-semibold text-rp-text">
                    {user.name}
                  </p>
                  <Badge variant="default" className="text-[10px]">
                    {user.role}
                  </Badge>
                </div>
                <p className="truncate text-[11px] font-normal text-rp-text-secondary">
                  {user.email}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/profile" className="flex items-center gap-2">
                  <User className="h-3.5 w-3.5 text-rp-text-secondary" />
                  <span>Profile</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings" className="flex items-center gap-2">
                  <Settings className="h-3.5 w-3.5 text-rp-text-secondary" />
                  <span>Settings</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/login" className="flex items-center gap-2">
                  <LogIn className="h-3.5 w-3.5 text-rp-text-secondary" />
                  <span>Switch Account</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => void logout()}
                className="text-rose-600 focus:bg-rose-500/10 focus:text-rose-500"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {visibleLiveToast ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 border-t border-rp-border bg-rp-primary/10 px-4 py-2 text-xs text-rp-text sm:px-6"
        >
          <span className="truncate">
            <strong className="capitalize">{visibleLiveToast.severity} alert:</strong>{" "}
            {visibleLiveToast.title}
          </span>
          <div className="flex shrink-0 items-center gap-3">
            <Link
              href={`/notifications?alertId=${encodeURIComponent(visibleLiveToast.id)}`}
              onClick={() => {
                setHasNewLiveAlert(false);
                setLiveToastAlert(null);
              }}
              className="font-semibold text-rp-primary underline"
            >
              View
            </Link>
            <button
              type="button"
              onClick={() => setLiveToastAlert(null)}
              className="text-rp-text-secondary underline hover:text-rp-text cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
