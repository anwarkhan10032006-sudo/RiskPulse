import { env, hasConfiguredBackend } from "@/config/env";
import { buildSyntheticSignalSummary } from "@/features/customer-intelligence/data/syntheticFoundation";
import type {
  AdapterResult,
  CustomerIntelligenceSignalSummary,
} from "@/features/customer-intelligence/types";
import { fetchCustomerById, fetchCustomers } from "@/services/api/riskpulse";
import type { CustomerSummary } from "@/types/risk";

/**
 * Phase 1 isolated API adapter for Customer Intelligence & Security.
 *
 * Uses Person 1's shared customer endpoints when available and falls back to
 * clearly labelled synthetic fixtures while Person 2's dedicated backend APIs
 * are not yet implemented.
 */
export async function loadCustomerDirectoryForIntel(): Promise<
  AdapterResult<CustomerSummary[]>
> {
  const result = await fetchCustomers();
  return {
    data: result.items,
    isSynthetic: result.isSynthetic,
    backendStatus: result.isSynthetic ? "synthetic_fallback" : "live",
    notice: result.isSynthetic
      ? "Displaying Person 1 synthetic customer directory until Person 2 backend APIs are connected."
      : undefined,
  };
}

export async function loadCustomerSignalSummary(
  customerId: string,
): Promise<AdapterResult<CustomerIntelligenceSignalSummary | null>> {
  const trimmedId = customerId.trim();
  if (!trimmedId) {
    return {
      data: null,
      isSynthetic: false,
      backendStatus: "awaiting_contract",
    };
  }

  const customerResult = await fetchCustomerById(trimmedId);
  if (!customerResult.customer) {
    return {
      data: null,
      isSynthetic: customerResult.isSynthetic,
      backendStatus: hasConfiguredBackend()
        ? "awaiting_contract"
        : "synthetic_fallback",
      notice: `Customer "${trimmedId}" was not found in the active data source.`,
    };
  }

  // Dedicated Person 2 intelligence-summary endpoints are not yet available.
  // Do not call unconfirmed endpoints; surface explicit awaiting_contract / synthetic state.
  if (!env.enableDemoData && !hasConfiguredBackend()) {
    throw new Error(
      "Backend API is not configured and synthetic demo data is disabled.",
    );
  }

  return {
    data: buildSyntheticSignalSummary(customerResult.customer),
    isSynthetic: true,
    backendStatus: hasConfiguredBackend()
      ? "awaiting_contract"
      : "synthetic_fallback",
    notice:
      "Customer Intelligence sub-endpoints (onboarding, devices, signatures, biometrics, behaviour) are awaiting Person 2 API contract implementation. Signal summary below is a clearly labelled Phase 1 synthetic adapter.",
  };
}
