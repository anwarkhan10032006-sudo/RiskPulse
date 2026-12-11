"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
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
import { requestPasswordReset } from "@/features/auth";

const forgotSchema = z.object({
  email: z.string().email("Enter a valid work email address."),
});

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [resultMessage, setResultMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResultMessage(null);

    const parsed = forgotSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid email.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await requestPasswordReset(parsed.data.email);
      if (!response.accepted) {
        setError(response.message);
      } else {
        setResultMessage(response.message);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to request password reset.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Reset Password</CardTitle>
        <CardDescription>
          Enter your institutional email to receive password recovery steps.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-4">
          {resultMessage ? (
            <div className="flex items-start gap-2 rounded-lg border border-rp-success/40 bg-rp-success/10 p-3 text-xs text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-rp-success" />
              <span>{resultMessage}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="reset-email" className="text-xs font-medium text-rp-text">
              Work Email
            </label>
            <Input
              id="reset-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@institution.com"
            />
            {error ? <p className="text-xs text-rp-critical">{error}</p> : null}
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sending request...</span>
              </>
            ) : (
              <span>Send Reset Instructions</span>
            )}
          </Button>
          <div className="flex w-full items-center justify-between text-xs text-rp-text-secondary">
            <Link href="/login" className="text-rp-primary hover:underline">
              Back to Sign In
            </Link>
            <Link href="/dashboard" className="hover:text-rp-text">
              Workspace
            </Link>
          </div>
        </CardFooter>
      </form>
    </Card>
  );
}
