"use client";

import * as React from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, LogOut, Shield, User } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/shared/PageHeader";
import { SyntheticDataBadge } from "@/components/shared/SyntheticDataBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { changeUserPassword, updateUserProfile } from "@/services/auth";

const profileSchema = z.object({
  name: z.string().min(2, "Display name must be at least 2 characters."),
  department: z.string().min(2, "Department must be at least 2 characters."),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .regex(/[A-Z]/, "Include at least one uppercase letter.")
      .regex(/[0-9]/, "Include at least one digit."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New passwords do not match.",
    path: ["confirmPassword"],
  });

export default function ProfilePage() {
  const { user, isDemoSession, updateProfileState, logout } = useAuth();

  const [nameInput, setNameInput] = React.useState<{
    base: string;
    value: string;
  } | null>(null);
  const [departmentInput, setDepartmentInput] = React.useState<{
    base: string;
    value: string;
  } | null>(null);

  const name =
    nameInput && nameInput.base === user.name ? nameInput.value : user.name;
  const setName = (value: string) =>
    setNameInput({ base: user.name, value });

  const baseDept = user.department ?? "";
  const department =
    departmentInput && departmentInput.base === baseDept
      ? departmentInput.value
      : baseDept;
  const setDepartment = (value: string) =>
    setDepartmentInput({ base: baseDept, value });

  const [profileStatus, setProfileStatus] = React.useState<string | null>(null);
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [savingProfile, setSavingProfile] = React.useState(false);

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPasswords, setShowPasswords] = React.useState(false);
  const [passwordStatus, setPasswordStatus] = React.useState<string | null>(null);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const [savingPassword, setSavingPassword] = React.useState(false);

  async function handleProfileSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileStatus(null);
    setProfileError(null);

    const parsed = profileSchema.safeParse({ name, department });
    if (!parsed.success) {
      setProfileError(parsed.error.issues[0]?.message ?? "Invalid profile input.");
      return;
    }

    setSavingProfile(true);
    try {
      const res = await updateUserProfile(parsed.data);
      updateProfileState(parsed.data);
      setProfileStatus(
        res.isDemo
          ? "Profile updated in demo session state."
          : "Profile updated successfully.",
      );
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to update profile.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordStatus(null);
    setPasswordError(null);

    const parsed = passwordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      setPasswordError(parsed.error.issues[0]?.message ?? "Invalid password input.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changeUserPassword({
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      });
      setPasswordStatus(res.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : "Unable to update password.",
      );
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Profile"
        description="Manage operator profile information, password security, and active session."
        badge={
          <div className="flex items-center gap-2">
            <Badge variant="default">{user.role}</Badge>
            {isDemoSession ? <SyntheticDataBadge label="Demo Session" /> : null}
          </div>
        }
        actions={
          <Button variant="destructive" size="sm" onClick={() => void logout()}>
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-4 w-4 text-rp-primary" />
              <span>Profile Details</span>
            </CardTitle>
            <CardDescription>
              Update your display name and operational unit
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-rp-text">Email</label>
                <Input value={user.email} disabled />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-name" className="text-xs font-medium text-rp-text">
                  Display Name
                </label>
                <Input
                  id="prof-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-dept" className="text-xs font-medium text-rp-text">
                  Department
                </label>
                <Input
                  id="prof-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                />
              </div>

              {profileError ? (
                <p className="text-xs text-rp-critical">{profileError}</p>
              ) : null}
              {profileStatus ? (
                <p className="flex items-center gap-1.5 text-xs text-rp-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{profileStatus}</span>
                </p>
              ) : null}

              <Button type="submit" size="sm" disabled={savingProfile}>
                {savingProfile ? "Saving..." : "Save Profile"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-rp-primary" />
              <span>Change Password</span>
            </CardTitle>
            <CardDescription>
              Enforces strong password rules before backend submission
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="curr-pass" className="text-xs font-medium text-rp-text">
                  Current Password
                </label>
                <div className="relative">
                  <Input
                    id="curr-pass"
                    type={showPasswords ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((prev) => !prev)}
                    aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-rp-text-muted hover:text-rp-text"
                  >
                    {showPasswords ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="new-pass" className="text-xs font-medium text-rp-text">
                  New Password
                </label>
                <Input
                  id="new-pass"
                  type={showPasswords ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 chars, 1 uppercase, 1 digit"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="confirm-new-pass" className="text-xs font-medium text-rp-text">
                  Confirm New Password
                </label>
                <Input
                  id="confirm-new-pass"
                  type={showPasswords ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              {passwordError ? (
                <p className="text-xs text-rp-critical">{passwordError}</p>
              ) : null}
              {passwordStatus ? (
                <p className="flex items-center gap-1.5 text-xs text-rp-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{passwordStatus}</span>
                </p>
              ) : null}

              <Button type="submit" variant="secondary" size="sm" disabled={savingPassword}>
                {savingPassword ? "Updating..." : "Update Password"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="h-4 w-4 text-rp-primary" />
            <span>Role Access Overview ({user.role})</span>
          </CardTitle>
          <CardDescription>
            UI visibility rules active for your role; backend endpoints enforce
            authoritative permissions.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3">
            <p className="font-semibold text-rp-text">Core Monitoring</p>
            <p className="mt-1 text-rp-text-secondary">
              Dashboard, Customers, Notifications, Reports (All Roles)
            </p>
          </div>
          <div className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3">
            <p className="font-semibold text-rp-text">Fraud Investigation (P4)</p>
            <p className="mt-1 text-rp-text-secondary">
              {user.role === "Admin" || user.role === "Investigator"
                ? "Enabled for Admin & Investigator roles"
                : "Restricted for Analyst role"}
            </p>
          </div>
          <div className="rounded-lg border border-rp-border bg-rp-sidebar/60 p-3">
            <p className="font-semibold text-rp-text">System Admin Controls</p>
            <p className="mt-1 text-rp-text-secondary">
              {user.role === "Admin"
                ? "Enabled for Admin role"
                : "Restricted to Admin role"}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
