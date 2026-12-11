"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";
import { ROUTE_TITLES } from "@/config/navigation";

function formatSegment(segment: string): string {
  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length === 0) {
    return null;
  }

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-rp-text-secondary">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:text-rp-text"
      >
        <Home className="h-3.5 w-3.5" />
        <span>RiskPulse</span>
      </Link>
      {segments.map((segment, idx) => {
        const href = `/${segments.slice(0, idx + 1).join("/")}`;
        const isLast = idx === segments.length - 1;
        const label = ROUTE_TITLES[href] ?? formatSegment(segment);

        return (
          <span key={href} className="inline-flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-rp-text-muted" />
            {isLast ? (
              <span className="font-medium text-rp-text">{label}</span>
            ) : (
              <Link
                href={href}
                className="rounded px-1 py-0.5 transition-colors hover:text-rp-text"
              >
                {label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
