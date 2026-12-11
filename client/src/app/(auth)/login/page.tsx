"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, ShieldAlert } from "lucide-react";
import { z } from "zod";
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
import { checkBackendHealth } from "@/lib/apiClient";

const loginSchema = z.object({
  email: z.string().email("Enter a valid work email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export default function LoginPage() {
  const router = useRouter();
  const { setSessionUser } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [backendStatus, setBackendStatus] = React.useState<{
    reachable: boolean;
    database: string;
  } | null>(null);
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {},
  );
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    void checkBackendHealth().then((status) => {
      if (active) {
        setBackendStatus({
          reachable: status.reachable,
          database: status.database,
        });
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
      setSessionUser(result.user, result.isDemoSession);
      router.push("/dashboard");
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Authentication failed. Please check your credentials.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xl">Sign in to RiskPulse</CardTitle>
          {backendStatus ? (
            backendStatus.reachable ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-rp-success/30 bg-rp-success/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                API Online · DB {backendStatus.database}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-rp-critical/30 bg-rp-critical/15 px-2 py-0.5 text-xs font-medium text-red-300">
                API Unreachable
              </span>
            )
          ) : null}
        </div>
        <CardDescription>
          Authenticate with your RiskPulse operator credentials to access live
          fraud monitoring and investigations.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-4">
          {serverError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rp-critical/40 bg-rp-critical/10 p-3 text-xs text-red-200"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rp-critical" />
              <span>{serverError}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="text-xs font-medium text-rp-text"
            >
              Work Email
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@riskpulse.io"
            />
            {fieldErrors.email ? (
              <p className="text-xs text-rp-critical">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="text-xs font-medium text-rp-text"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs text-rp-primary hover:underline"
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
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-rp-text-muted hover:text-rp-text"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {fieldErrors.password ? (
              <p className="text-xs text-rp-critical">{fieldErrors.password}</p>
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
              <span>Sign In</span>
            )}
          </Button>
          <p className="text-center text-xs text-rp-text-secondary">
            Need operator access?{" "}
            <Link
              href="/register"
              className="font-medium text-rp-primary hover:underline"
            >
              Create an account
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
