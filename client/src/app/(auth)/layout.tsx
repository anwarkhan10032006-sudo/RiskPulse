import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#F5F7FB] via-[#EEF2FF]/60 to-[#F8FAFC] px-4 py-10">
      <Link href="/login" className="mb-8 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0F172A] via-indigo-600 to-violet-600 text-white shadow-md">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <p className="text-lg font-bold tracking-tight text-slate-900">
            RiskPulse
          </p>
          <p className="text-xs text-slate-500">Fraud Protection Workspace</p>
        </div>
      </Link>
      <div className="w-full max-w-lg">{children}</div>
    </div>
  );
}
