import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AuthProvider } from "@/features/auth";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "RiskPulse | Financial Fraud & Risk Monitoring",
    template: "%s | RiskPulse",
  },
  description:
    "AI-powered fraudulent behaviour detection and financial risk monitoring platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-rp-bg text-rp-text antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
