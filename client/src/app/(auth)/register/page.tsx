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
import { registerUser, useAuth } from "@/features/auth";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/auth";

const registerSchema = z
  .object({
    name: z.string().min(2, "Full name must be at least 2 characters."),
    email: z.string().email("Enter a valid work email address."),
    department: z.string().min(2, "Specify your team or department."),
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

const ROLES: Array<{ role: UserRole; hint: string }> = [
  { role: "Admin", hint: "Full control" },
  { role: "Investigator", hint: "Case review" },
  { role: "Analyst", hint: "Monitoring" },
];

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
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {},
  );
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
        error instanceof Error ? error.message : "Unable to create account.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="shadow-lg shadow-slate-200/70">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl">Create Account</CardTitle>
        <CardDescription>
          Choose your role and set up your RiskPulse access.
        </CardDescription>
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
            <label className="text-xs font-medium text-slate-700">
              Account Role
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ROLES.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => setRole(item.role)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left transition-all cursor-pointer",
                    role === item.role
                      ? "border-indigo-500 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-500/20"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100",
                  )}
                >
                  <p className="text-xs font-semibold">{item.role}</p>
                  <p className="text-[11px] opacity-75">{item.hint}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="reg-name"
                className="text-xs font-medium text-slate-700"
              >
                Full Name
              </label>
              <Input
                id="reg-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
              {fieldErrors.name ? (
                <p className="text-xs text-rose-600">{fieldErrors.name}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="reg-dept"
                className="text-xs font-medium text-slate-700"
              >
                Department
              </label>
              <Input
                id="reg-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
              {fieldErrors.department ? (
                <p className="text-xs text-rose-600">
                  {fieldErrors.department}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="reg-email"
              className="text-xs font-medium text-slate-700"
            >
              Work Email
            </label>
            <Input
              id="reg-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
            />
            {fieldErrors.email ? (
              <p className="text-xs text-rose-600">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="reg-pass"
                className="text-xs font-medium text-slate-700"
              >
                Password
              </label>
              <div className="relative">
                <Input
                  id="reg-pass"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, 1 uppercase"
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

            <div className="space-y-1">
              <label
                htmlFor="reg-confirm"
                className="text-xs font-medium text-slate-700"
              >
                Confirm Password
              </label>
              <Input
                id="reg-confirm"
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
              />
              {fieldErrors.confirmPassword ? (
                <p className="text-xs text-rose-600">
                  {fieldErrors.confirmPassword}
                </p>
              ) : null}
            </div>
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
          <p className="text-center text-xs text-slate-500">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-indigo-600 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
