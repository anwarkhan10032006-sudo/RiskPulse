import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-rp-primary/30 bg-rp-primary/15 text-purple-300",
        neutral: "border-rp-border bg-rp-sidebar text-rp-text-secondary",
        success: "border-rp-success/30 bg-rp-success/15 text-emerald-300",
        warning: "border-rp-warning/30 bg-rp-warning/15 text-amber-300",
        critical: "border-rp-critical/30 bg-rp-critical/15 text-red-300",
        info: "border-rp-info/30 bg-rp-info/15 text-sky-300",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { badgeVariants };
