import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Gemini AI Assistant",
  description:
    "Ask questions to analyse RiskPulse customers, transactions, connections, and investigation cases.",
};

export default function CopilotLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
