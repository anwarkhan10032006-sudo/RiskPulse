import type { UserRole } from "./auth";

export type NavOwner = "person-1" | "person-3" | "person-4";

export interface NavigationItem {
  id: string;
  label: string;
  href: string;
  icon:
    | "layout-dashboard"
    | "users"
    | "bell"
    | "bar-chart-3"
    | "fingerprint"
    | "network"
    | "settings"
    | "user-circle"
    | "shield-alert"
    | "git-fork"
    | "bot"
    | "play"
    | "scale"
    | "activity";
  section: "core" | "modules" | "account";
  owner: NavOwner;
  allowedRoles: UserRole[];
  badgeText?: string;
  description?: string;
}

export interface BreadcrumbSegment {
  label: string;
  href?: string;
}
