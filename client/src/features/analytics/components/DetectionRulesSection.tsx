"use client";

import * as React from "react";
import { Lock } from "lucide-react";
import type { DetectionRuleItem } from "../types";

interface DetectionRulesSectionProps {
  rules: DetectionRuleItem[];
  isAdmin: boolean;
  savingRuleCode: string | null;
  onToggleRule: (rule: DetectionRuleItem) => void;
}

export function DetectionRulesSection({
  rules,
  isAdmin,
  savingRuleCode,
  onToggleRule,
}: DetectionRulesSectionProps) {
  const activeCount = rules.filter((r) => r.enabled).length;

  return (
    <section
      aria-label="Detection Rules"
      className="rounded-xl border p-5"
      style={{
        backgroundColor: "var(--ci-card)",
        borderColor: "var(--ci-border)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            className="text-base font-semibold"
            style={{ color: "var(--ci-text)" }}
          >
            Detection Rules
          </h2>
          <p
            className="text-xs"
            style={{ color: "var(--ci-text-secondary)" }}
          >
            {activeCount} of {rules.length} rules currently active.
          </p>
        </div>

        {!isAdmin ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: "var(--ci-subtle)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text-secondary)",
            }}
          >
            <Lock className="h-3 w-3" />
            <span>Admin permission required to edit rules</span>
          </span>
        ) : null}
      </div>

      {rules.length === 0 ? (
        <div
          className="mt-4 rounded-xl border px-4 py-8 text-center text-xs"
          style={{
            backgroundColor: "var(--ci-subtle)",
            borderColor: "var(--ci-border)",
            color: "var(--ci-text-secondary)",
          }}
        >
          Not enough data
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: "var(--ci-border)",
                  color: "var(--ci-text-secondary)",
                }}
              >
                <th className="py-2.5 pr-4 font-semibold">Rule Name</th>
                <th className="py-2.5 pr-4 font-semibold">Short Description</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                <th className="py-2.5 pr-4 font-semibold">Trigger Count</th>
                <th className="py-2.5 font-semibold">Enable / Disable</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => {
                const isSaving = savingRuleCode === rule.code;
                return (
                  <tr
                    key={rule.id}
                    className="border-b"
                    style={{ borderColor: "var(--ci-border)" }}
                  >
                    <td
                      className="py-3 pr-4 font-semibold"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {rule.name}
                    </td>
                    <td
                      className="max-w-md py-3 pr-4 leading-relaxed"
                      style={{ color: "var(--ci-text-secondary)" }}
                    >
                      {rule.description}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className="inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold"
                        style={
                          rule.enabled
                            ? {
                                backgroundColor: "rgba(5, 150, 105, 0.14)",
                                color: "#059669",
                              }
                            : {
                                backgroundColor: "rgba(119, 113, 107, 0.16)",
                                color: "var(--ci-text-secondary)",
                              }
                        }
                      >
                        {rule.enabled ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td
                      className="py-3 pr-4 font-semibold"
                      style={{ color: "var(--ci-text)" }}
                    >
                      {rule.triggerCount.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={rule.enabled}
                        aria-label={`${rule.enabled ? "Disable" : "Enable"} ${rule.name}`}
                        disabled={!isAdmin || isSaving}
                        onClick={() => onToggleRule(rule)}
                        className="inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        style={{
                          backgroundColor: rule.enabled
                            ? "var(--ci-accent)"
                            : "var(--ci-border)",
                        }}
                      >
                        <span
                          className="h-5 w-5 rounded-full bg-white shadow-sm transition-transform"
                          style={{
                            transform: rule.enabled
                              ? "translateX(20px)"
                              : "translateX(0px)",
                          }}
                        />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
