import { apiClient } from "@/lib/apiClient";

export interface CopilotRecordReference {
  id: string;
  displayId: string;
  label: string;
  entityType: "customer" | "case" | "alert" | "transaction";
  href: string;
}

export interface CopilotQueryApiResponse {
  conversationId: string;
  answer: string;
  findings: string[];
  references: CopilotRecordReference[];
  toolsUsed: string[];
  createdAt: string;
}

export async function sendCopilotMessage(
  message: string,
  conversationId?: string,
): Promise<CopilotQueryApiResponse> {
  const res = await apiClient.post<CopilotQueryApiResponse>(
    "/copilot/query",
    {
      message,
      conversationId: conversationId || undefined,
    },
    { timeoutMs: 60000 },
  );
  return res.data;
}

export async function clearCopilotSession(
  conversationId?: string,
): Promise<void> {
  await apiClient.post(
    "/copilot/clear",
    { conversationId: conversationId || undefined },
    { timeoutMs: 10000 },
  );
}
