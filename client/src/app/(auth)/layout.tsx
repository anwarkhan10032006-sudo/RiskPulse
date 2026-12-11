import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-rp-bg px-4 py-10">
      <Link href="/dashboard" className="mb-8 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rp-primary/15 text-rp-primary ring-1 ring-rp-primary/30">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <p className="text-base font-semibold text-rp-text">RiskPulse</p>
          <p className="text-xs text-rp-text-secondary">
            Fraud Risk Monitoring Platform
          </p>
        </div>
      </Link>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
