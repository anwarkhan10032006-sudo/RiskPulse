import { env, hasConfiguredBackend } from "@/config/env";
import { SYNTHETIC_CUSTOMERS } from "@/data/mock/customers";
import { SYNTHETIC_DASHBOARD_OVERVIEW } from "@/data/mock/dashboard";
import { SYNTHETIC_ALERTS } from "@/data/mock/notifications";
import { getSyntheticReportData } from "@/data/mock/reports";
import { apiClient } from "@/services/api/client";
import type {
  AlertItem,
  AlertStatus,
  CustomerSummary,
  DashboardOverviewData,
  ReportDateRange,
  ReportSummaryData,
} from "@/types/risk";

/**
 * Fetches data from Person 2's backend when configured, falling back to
 * clearly labelled synthetic demo data only when NEXT_PUBLIC_ENABLE_DEMO_DATA=true.
 */
async function withDemoFallback<T>(
  remoteCall: () => Promise<T>,
  demoFactory: () => T,
): Promise<T> {
  if (!hasConfiguredBackend()) {
    if (env.enableDemoData) {
      return demoFactory();
    }
    throw new Error("Backend API is not configured and demo data is disabled.");
  }

  try {
    return await remoteCall();
  } catch (error) {
    if (env.enableDemoData) {
      return demoFactory();
    }
    throw error;
  }
}

export async function fetchDashboardOverview(): Promise<DashboardOverviewData> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<DashboardOverviewData>("/dashboard/overview");
      return { ...response.data, isSynthetic: Boolean(response.meta?.isSynthetic) };
    },
    () => SYNTHETIC_DASHBOARD_OVERVIEW,
  );
}

export async function fetchCustomers(): Promise<{
  items: CustomerSummary[];
  isSynthetic: boolean;
}> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<CustomerSummary[]>("/customers");
      return {
        items: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => ({
      items: SYNTHETIC_CUSTOMERS,
      isSynthetic: true,
    }),
  );
}

export async function fetchCustomerById(customerId: string): Promise<{
  customer: CustomerSummary | null;
  isSynthetic: boolean;
}> {
  return withDemoFallback<{
    customer: CustomerSummary | null;
    isSynthetic: boolean;
  }>(
    async () => {
      const response = await apiClient.get<CustomerSummary>(
        `/customers/${encodeURIComponent(customerId)}`,
      );
      return {
        customer: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => ({
      customer:
        SYNTHETIC_CUSTOMERS.find(
          (item) => item.id.toLowerCase() === customerId.toLowerCase(),
        ) ?? null,
      isSynthetic: true,
    }),
  );
}

export async function fetchAlerts(): Promise<{
  items: AlertItem[];
  isSynthetic: boolean;
}> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<AlertItem[]>("/notifications");
      return {
        items: response.data,
        isSynthetic: Boolean(response.meta?.isSynthetic),
      };
    },
    () => ({
      items: SYNTHETIC_ALERTS,
      isSynthetic: true,
    }),
  );
}

export async function updateAlertStatusRemote(
  alertId: string,
  status: AlertStatus,
): Promise<{ updated: boolean; isSynthetic: boolean }> {
  return withDemoFallback<{ updated: boolean; isSynthetic: boolean }>(
    async () => {
      await apiClient.patch(`/notifications/${encodeURIComponent(alertId)}`, {
        status,
      });
      return { updated: true, isSynthetic: false };
    },
    () => ({ updated: true, isSynthetic: true }),
  );
}

export async function fetchReportsSummary(
  dateRange: ReportDateRange,
): Promise<ReportSummaryData> {
  return withDemoFallback(
    async () => {
      const response = await apiClient.get<ReportSummaryData>("/reports/summary", {
        params: { range: dateRange },
      });
      return { ...response.data, isSynthetic: Boolean(response.meta?.isSynthetic) };
    },
    () => getSyntheticReportData(dateRange),
  );
}
