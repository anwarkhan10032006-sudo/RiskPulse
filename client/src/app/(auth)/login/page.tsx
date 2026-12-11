"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Eye,
  EyeOff,
  Loader2,
  SearchCheck,
  Shield,
  ShieldAlert,
} from "lucide-react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { loginUser, useAuth } from "@/features/auth";
import { checkBackendHealth, clearAuthToken } from "@/lib/apiClient";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/auth";

const loginSchema = z.object({
  email: z.string().email("Enter a valid work email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

const PORTALS: Array<{
  role: UserRole;
  title: string;
  subtitle: string;
  badge: string;
  icon: typeof Shield;
  activeClasses: string;
  iconClasses: string;
}> = [
  {
    role: "Admin",
    title: "Admin Portal",
    subtitle: "Full system controls, risk rules, alerts, and case management.",
    badge: "Full Control",
    icon: Shield,
    activeClasses:
      "border-indigo-500 bg-indigo-50/90 text-indigo-900 ring-1 ring-indigo-500/20",
    iconClasses: "bg-indigo-100 text-indigo-600",
  },
  {
    role: "Investigator",
    title: "Investigator Portal",
    subtitle: "Cases, linked accounts, mule checks, and alert resolution.",
    badge: "Investigations",
    icon: SearchCheck,
    activeClasses:
      "border-violet-500 bg-violet-50/90 text-violet-900 ring-1 ring-violet-500/20",
    iconClasses: "bg-violet-100 text-violet-600",
  },
  {
    role: "Analyst",
    title: "Analyst Portal",
    subtitle: "Live monitoring, customer checks, alert triage, and reports.",
    badge: "Monitoring",
    icon: BarChart3,
    activeClasses:
      "border-emerald-500 bg-emerald-50/90 text-emerald-900 ring-1 ring-emerald-500/20",
    iconClasses: "bg-emerald-100 text-emerald-600",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { setSessionUser } = useAuth();
  const [selectedPortal, setSelectedPortal] = React.useState<UserRole>("Admin");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [systemOnline, setSystemOnline] = React.useState<boolean | null>(null);
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {},
  );
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const activePortal =
    PORTALS.find((p) => p.role === selectedPortal) ?? PORTALS[0];

  React.useEffect(() => {
    let active = true;
    void checkBackendHealth().then((status) => {
      if (active) {
        setSystemOnline(status.reachable && status.status === "ok");
      }
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await loginUser(parsed.data);

      if (result.user.role !== selectedPortal) {
        clearAuthToken();
        setServerError(
          `This account belongs to the ${result.user.role} Portal. Please select the ${result.user.role} tab to sign in.`,
        );
        return;
      }

      setSessionUser(result.user, result.isDemoSession);
      router.push("/dashboard");
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Sign in failed. Please check your email and password.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="shadow-lg shadow-slate-200/70">
      <CardHeader className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-xl">{activePortal.title}</CardTitle>
            <CardDescription className="mt-1">
              {activePortal.subtitle}
            </CardDescription>
          </div>
          {systemOnline !== null ? (
            <Badge variant={systemOnline ? "success" : "critical"}>
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  systemOnline ? "bg-emerald-500" : "bg-rose-500",
                )}
              />
              <span>{systemOnline ? "Online" : "Offline"}</span>
            </Badge>
          ) : null}
        </div>

        <div
          role="tablist"
          aria-label="Select access portal"
          className="grid grid-cols-3 gap-2"
        >
          {PORTALS.map((portal) => {
            const Icon = portal.icon;
            const isSelected = portal.role === selectedPortal;
            return (
              <button
                key={portal.role}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setSelectedPortal(portal.role);
                  setServerError(null);
                }}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl border px-3 py-2.5 text-center transition-all cursor-pointer",
                  isSelected
                    ? portal.activeClasses
                    : "border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-lg",
                    isSelected
                      ? portal.iconClasses
                      : "bg-white text-slate-500 border border-slate-200",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="text-xs font-semibold">{portal.role}</span>
              </button>
            );
          })}
        </div>
      </CardHeader>

      <form onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-4">
          {serverError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{serverError}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="text-xs font-medium text-slate-700"
            >
              Work Email
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
            />
            {fieldErrors.email ? (
              <p className="text-xs text-rose-600">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="text-xs font-medium text-slate-700"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {fieldErrors.password ? (
              <p className="text-xs text-rose-600">{fieldErrors.password}</p>
            ) : null}
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign In to {activePortal.title}</span>
            )}
          </Button>
          <p className="text-center text-xs text-slate-500">
            New to RiskPulse?{" "}
            <Link
              href="/register"
              className="font-medium text-indigo-600 hover:underline"
            >
              Create an account
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
