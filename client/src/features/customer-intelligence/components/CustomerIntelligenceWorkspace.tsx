"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertCircle,
  LayoutGrid,
  Laptop,
  Moon,
  ShieldAlert,
  Sun,
  UserCheck,
  Users,
} from "lucide-react";
import {
  fetchCustomerDirectory,
  fetchCustomerIntelligenceBundle,
} from "../services/customerIntelApi";
import type {
  CustomerIntelligenceBundle,
  CustomerIntelligenceTabId,
  CustomerListItem,
} from "../types";
import { BehaviouralDnaSection } from "./BehaviouralDnaSection";
import { CustomerSelectorBar } from "./CustomerSelectorBar";
import { CustomerSummaryStrip } from "./CustomerSummaryStrip";
import { DeviceSecuritySection } from "./DeviceSecuritySection";
import { IdentityVerificationSection } from "./IdentityVerificationSection";
import { OverviewSection } from "./OverviewSection";
import { RiskAssessmentSection } from "./RiskAssessmentSection";

const TABS: Array<{
  id: CustomerIntelligenceTabId;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: "overview", label: "1. Overview", icon: LayoutGrid },
  { id: "identity", label: "2. Identity & Verification", icon: UserCheck },
  { id: "devices", label: "3. Device & Security", icon: Laptop },
  { id: "behaviour", label: "4. Behavioural DNA", icon: Activity },
  { id: "risk", label: "5. Risk Assessment", icon: ShieldAlert },
];

const THEME_STORAGE_KEY = "riskpulse_ci_theme";
const THEME_EVENT = "riskpulse-ci-theme-change";

function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function getClientThemeSnapshot(): "light" | "dark" {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

export function CustomerIntelligenceWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedCustomerId = searchParams.get("customerId") ?? "";

  const theme = React.useSyncExternalStore(
    subscribeTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot,
  );

  const [activeTab, setActiveTab] =
    React.useState<CustomerIntelligenceTabId>("overview");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [refreshTick, setRefreshTick] = React.useState(0);

  const [directoryState, setDirectoryState] = React.useState<{
    tick: number;
    items: CustomerListItem[];
    error: string | null;
  }>({ tick: -1, items: [], error: null });

  const [detailState, setDetailState] = React.useState<{
    customerId: string;
    tick: number;
    data: CustomerIntelligenceBundle | null;
    error: string | null;
  }>({ customerId: "", tick: -1, data: null, error: null });

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  // 1. Load live customer list
  React.useEffect(() => {
    const controller = new AbortController();

    void fetchCustomerDirectory(undefined, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setDirectoryState({ tick: refreshTick, items, error: null });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setDirectoryState((prev) => ({
          tick: refreshTick,
          items: prev.items,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load customer directory.",
        }));
      });

    return () => controller.abort();
  }, [refreshTick]);

  // 2. Load selected customer's live 5-section bundle with strict race-condition cancellation
  const requestSeqRef = React.useRef(0);

  React.useEffect(() => {
    if (!selectedCustomerId) {
      return;
    }

    const controller = new AbortController();
    const requestSeq = ++requestSeqRef.current;

    void fetchCustomerIntelligenceBundle(selectedCustomerId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted || requestSeq !== requestSeqRef.current) {
          return;
        }
        setDetailState({
          customerId: selectedCustomerId,
          tick: refreshTick,
          data,
          error: null,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || requestSeq !== requestSeqRef.current) {
          return;
        }
        setDetailState({
          customerId: selectedCustomerId,
          tick: refreshTick,
          data: null,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load customer intelligence data.",
        });
      });

    return () => controller.abort();
  }, [selectedCustomerId, refreshTick]);

  const customers = directoryState.items;
  const loadingList = directoryState.tick !== refreshTick;
  const listError = directoryState.error;

  const isDetailCurrent =
    Boolean(selectedCustomerId) &&
    detailState.customerId === selectedCustomerId &&
    detailState.tick === refreshTick;
  const loadingDetail = Boolean(selectedCustomerId) && !isDetailCurrent;
  const bundle = isDetailCurrent ? detailState.data : null;
  const detailError = isDetailCurrent ? detailState.error : null;

  const handleSelectCustomer = (nextId: string) => {
    setActiveTab("overview");
    if (!nextId) {
      router.replace("/customer-intelligence");
    } else {
      router.replace(
        `/customer-intelligence?customerId=${encodeURIComponent(nextId)}`,
      );
    }
  };

  return (
    <div
      data-ci-theme={theme}
      className={`${theme === "dark" ? "dark" : ""} -m-4 min-h-[calc(100vh-4rem)] p-4 transition-colors sm:-m-6 sm:p-6`}
      style={{
        backgroundColor: "var(--ci-bg)",
        color: "var(--ci-text)",
      }}
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ color: "var(--ci-text)" }}
            >
              Customer Intelligence
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Understand customer identity, security and behaviour in one place.
            </p>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            className="inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
              color: "var(--ci-text)",
            }}
          >
            {theme === "light" ? (
              <>
                <Moon className="h-3.5 w-3.5" style={{ color: "var(--ci-accent)" }} />
                <span>Dark theme</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5" style={{ color: "var(--ci-accent)" }} />
                <span>Light theme</span>
              </>
            )}
          </button>
        </div>

        {/* Directory API Error */}
        {listError ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-300/70 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{listError}</span>
          </div>
        ) : null}

        {/* Customer Selector Bar */}
        <CustomerSelectorBar
          customers={customers}
          selectedCustomerId={selectedCustomerId}
          searchQuery={searchQuery}
          loadingList={loadingList}
          loadingDetail={loadingDetail}
          onSearchChange={setSearchQuery}
          onSelectCustomer={handleSelectCustomer}
          onRefresh={() => setRefreshTick((n) => n + 1)}
        />

        {/* Empty State — No Customer Selected */}
        {!selectedCustomerId ? (
          <div
            className="flex flex-col items-center justify-center rounded-xl border px-6 py-14 text-center"
            style={{
              backgroundColor: "var(--ci-card)",
              borderColor: "var(--ci-border)",
            }}
          >
            <div
              className="flex h-11 w-11 items-center justify-center rounded-full"
              style={{
                backgroundColor: "var(--ci-accent-soft)",
                color: "var(--ci-accent)",
              }}
            >
              <Users className="h-5 w-5" />
            </div>
            <h2
              className="mt-4 text-base font-semibold"
              style={{ color: "var(--ci-text)" }}
            >
              Select a customer to inspect
            </h2>
            <p
              className="mt-1 max-w-md text-xs"
              style={{ color: "var(--ci-text-secondary)" }}
            >
              Choose a customer from the dropdown above to review their overview,
              identity checks, registered devices, behavioural patterns, and risk
              assessment.
            </p>
            {customers.length > 0 ? (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {customers.slice(0, 5).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCustomer(c.id)}
                    className="rounded-lg border px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-80 cursor-pointer"
                    style={{
                      backgroundColor: "var(--ci-bg)",
                      borderColor: "var(--ci-border)",
                      color: "var(--ci-text)",
                    }}
                  >
                    {c.externalId} · {c.fullName}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Loading Skeleton for Selected Customer */}
        {selectedCustomerId && loadingDetail ? (
          <div className="space-y-4">
            <div
              className="h-20 animate-pulse rounded-xl border"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
              }}
            />
            <div
              className="h-11 animate-pulse rounded-xl border"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
              }}
            />
            <div
              className="h-64 animate-pulse rounded-xl border"
              style={{
                backgroundColor: "var(--ci-card)",
                borderColor: "var(--ci-border)",
              }}
            />
          </div>
        ) : null}

        {/* Customer Detail API Error */}
        {selectedCustomerId && detailError && !loadingDetail ? (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-300/70 bg-rose-500/10 px-4 py-3.5 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{detailError}</span>
            </div>
            <button
              type="button"
              onClick={() => setRefreshTick((n) => n + 1)}
              className="shrink-0 font-semibold underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Loaded Customer Summary + 5 Top-Level Tabs */}
        {bundle && !loadingDetail ? (
          <>
            <CustomerSummaryStrip bundle={bundle} />

            <div
              role="tablist"
              aria-label="Customer Intelligence Sections"
              className="flex flex-nowrap gap-1.5 overflow-x-auto border-b pb-3"
              style={{ borderColor: "var(--ci-border)" }}
            >
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className="inline-flex shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer"
                    style={
                      isActive
                        ? {
                            backgroundColor: "var(--ci-accent)",
                            borderColor: "var(--ci-accent)",
                            color: "#FFFFFF",
                          }
                        : {
                            backgroundColor: "var(--ci-card)",
                            borderColor: "var(--ci-border)",
                            color: "var(--ci-text-secondary)",
                          }
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {activeTab === "overview" ? <OverviewSection bundle={bundle} /> : null}
            {activeTab === "identity" ? (
              <IdentityVerificationSection bundle={bundle} />
            ) : null}
            {activeTab === "devices" ? (
              <DeviceSecuritySection bundle={bundle} />
            ) : null}
            {activeTab === "behaviour" ? (
              <BehaviouralDnaSection bundle={bundle} />
            ) : null}
            {activeTab === "risk" ? (
              <RiskAssessmentSection bundle={bundle} />
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
