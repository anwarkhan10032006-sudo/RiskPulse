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
  Shield,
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
import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/types/auth";
import { Breadcrumbs } from "./Breadcrumbs";

interface TopNavProps {
  onOpenMobileNav: () => void;
}

const ROLES: UserRole[] = ["Admin", "Investigator", "Analyst"];

export function TopNav({ onOpenMobileNav }: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isDemoSession, setPreviewRole, logout } = useAuth();
  const [searchQuery, setSearchQuery] = React.useState("");

  const baseSegment = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  const currentTitle =
    ROUTE_TITLES[pathname] ??
    (pathname.startsWith("/customers/") ? "Customer Risk Detail" : undefined) ??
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
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-rp-text sm:text-base">
              {currentTitle}
            </p>
            <div className="hidden sm:block">
              <Breadcrumbs />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <form
            onSubmit={handleSearchSubmit}
            className="relative hidden w-60 md:block lg:w-72"
            role="search"
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-rp-text-muted" />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search customer ID or name..."
              aria-label="Global search"
              className="h-9 bg-rp-sidebar pl-9 text-xs"
            />
          </form>

          <Button
            asChild
            variant="outline"
            size="icon"
            aria-label="Open notifications centre"
            className="relative"
          >
            <Link href="/notifications">
              <Bell className="h-4 w-4 text-rp-text-secondary" />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rp-critical" />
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
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-semibold text-rp-text">
                    {user.name}
                  </p>
                  {isDemoSession ? (
                    <Badge variant="warning" className="text-[10px]">
                      Demo
                    </Badge>
                  ) : null}
                </div>
                <p className="truncate text-[11px] font-normal text-rp-text-secondary">
                  {user.email}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-rp-text-muted">
                {isDemoSession
                  ? "Role View (Demo Only)"
                  : "Live Backend Role (JWT)"}
              </DropdownMenuLabel>
              {ROLES.map((role) => (
                <DropdownMenuItem
                  key={role}
                  disabled={!isDemoSession && user.role !== role}
                  onClick={() => setPreviewRole(role)}
                  className="justify-between"
                >
                  <span className="flex items-center gap-2">
                    <Shield className="h-3.5 w-3.5 text-rp-primary" />
                    <span>{role}</span>
                  </span>
                  {user.role === role ? (
                    <Badge variant="default" className="text-[10px]">
                      Active
                    </Badge>
                  ) : null}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/profile" className="flex items-center gap-2">
                  <User className="h-3.5 w-3.5 text-rp-text-secondary" />
                  <span>User Profile</span>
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
