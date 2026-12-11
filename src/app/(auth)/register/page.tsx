"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, ShieldAlert } from "lucide-react";
import { z } from "zod";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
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
import { useAuth } from "@/contexts/AuthContext";
import { registerUser } from "@/services/auth";
import type { UserRole } from "@/types/auth";

const registerSchema = z
  .object({
    name: z.string().min(2, "Full name must be at least 2 characters."),
    email: z.string().email("Enter a valid institutional email address."),
    department: z.string().min(2, "Specify your risk or compliance team."),
    role: z.enum(["Admin", "Investigator", "Analyst"]),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .regex(/[A-Z]/, "Include at least one uppercase letter.")
      .regex(/[0-9]/, "Include at least one digit."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

const ROLES: UserRole[] = ["Analyst", "Investigator", "Admin"];

export default function RegisterPage() {
  const router = useRouter();
  const { setSessionUser } = useAuth();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [department, setDepartment] = React.useState("Fraud Operations");
  const [role, setRole] = React.useState<UserRole>("Analyst");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const parsed = registerSchema.safeParse({
      name,
      email,
      department,
      role,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await registerUser({
        name: parsed.data.name,
        email: parsed.data.email,
        department: parsed.data.department,
        role: parsed.data.role,
        password: parsed.data.password,
      });
      setSessionUser(result.user, result.isDemoSession);
      router.push("/dashboard");
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : "Unable to register account.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xl">Create Operator Account</CardTitle>
          <SyntheticDataBadge label="Demo Auth Ready" />
        </div>
        <CardDescription>
          Register for RiskPulse fraud monitoring access.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-3.5">
          {serverError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rp-critical/40 bg-rp-critical/10 p-3 text-xs text-red-200"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rp-critical" />
              <span>{serverError}</span>
            </div>
          ) : null}

          <div className="space-y-1">
            <label htmlFor="reg-name" className="text-xs font-medium text-rp-text">
              Full Name
            </label>
            <Input
              id="reg-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sana Kulkarni"
            />
            {fieldErrors.name ? (
              <p className="text-xs text-rp-critical">{fieldErrors.name}</p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label htmlFor="reg-email" className="text-xs font-medium text-rp-text">
              Institutional Email
            </label>
            <Input
              id="reg-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sana.kulkarni@institution.com"
            />
            {fieldErrors.email ? (
              <p className="text-xs text-rp-critical">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="reg-dept" className="text-xs font-medium text-rp-text">
                Department
              </label>
              <Input
                id="reg-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
              {fieldErrors.department ? (
                <p className="text-xs text-rp-critical">{fieldErrors.department}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label htmlFor="reg-role" className="text-xs font-medium text-rp-text">
                Requested Role
              </label>
              <select
                id="reg-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="flex h-9 w-full rounded-lg border border-rp-border bg-rp-bg px-3 text-sm text-rp-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-primary/50"
              >
                {ROLES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="reg-pass" className="text-xs font-medium text-rp-text">
              Password
            </label>
            <div className="relative">
              <Input
                id="reg-pass"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, 1 uppercase, 1 digit"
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

          <div className="space-y-1">
            <label htmlFor="reg-confirm" className="text-xs font-medium text-rp-text">
              Confirm Password
            </label>
            <Input
              id="reg-confirm"
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            {fieldErrors.confirmPassword ? (
              <p className="text-xs text-rp-critical">
                {fieldErrors.confirmPassword}
              </p>
            ) : null}
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Creating account...</span>
              </>
            ) : (
              <span>Create Account</span>
            )}
          </Button>
          <p className="text-center text-xs text-rp-text-secondary">
            Already registered?{" "}
            <Link href="/login" className="font-medium text-rp-primary hover:underline">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
