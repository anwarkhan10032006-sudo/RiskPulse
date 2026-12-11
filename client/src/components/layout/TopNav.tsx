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
import {
  connectAlertSocket,
  getRealtimeAlertStatus,
  type RealtimeStatusInfo,
} from "@/lib/socket";
import { cn } from "@/lib/utils";

interface TopNavProps {
  onOpenMobileNav: () => void;
}

export function TopNav({ onOpenMobileNav }: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [realtimeStatus, setRealtimeStatus] =
    React.useState<RealtimeStatusInfo>(() => getRealtimeAlertStatus());
  const [hasNewLiveAlert, setHasNewLiveAlert] = React.useState(false);

  React.useEffect(() => {
    if (!isAuthenticated) return;
    const disconnect = connectAlertSocket({
      onStatusChange: setRealtimeStatus,
      onAlertCreated: () => setHasNewLiveAlert(true),
      onAlertUpdated: () => {},
    });
    return () => disconnect();
  }, [isAuthenticated]);

  const baseSegment = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  const currentTitle =
    ROUTE_TITLES[pathname] ??
    (pathname.startsWith("/customers/") ? "Customer Detail" : undefined) ??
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
    <header className="sticky top-0 z-30 border-b border-rp-border bg-rp-bg/95 backdrop-blur-xs">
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
          <h1 className="truncate text-sm font-semibold text-rp-text sm:text-base">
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
              aria-label="Global search"
              className="h-9 bg-rp-sidebar pl-9 text-xs"
            />
          </form>

          <div
            className="hidden items-center gap-1.5 rounded-full border border-rp-border bg-rp-card px-2.5 py-1 text-[11px] font-medium text-rp-text-secondary sm:inline-flex"
            title={realtimeStatus.endpoint ?? "Real-time Socket.IO stream"}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                isLive
                  ? "animate-pulse bg-emerald-400"
                  : isError
                    ? "bg-amber-400"
                    : "bg-slate-500",
              )}
            />
            <span>{isLive ? "Live" : isError ? "Reconnecting" : "Standby"}</span>
          </div>

          <Button
            asChild
            variant="outline"
            size="icon"
            aria-label="Open alerts"
            className="relative"
            onClick={() => setHasNewLiveAlert(false)}
          >
            <Link href="/notifications">
              <Bell className="h-4 w-4 text-rp-text-secondary" />
              {hasNewLiveAlert ? (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rp-critical" />
              ) : null}
            </Link>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2 px-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rp-primary/20 text-xs font-semibold text-rp-primary">
                  {user.avatarInitials}
                </span>
                <span className="hidden text-xs font-medium sm:inline">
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
                className="text-red-300 focus:text-red-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
