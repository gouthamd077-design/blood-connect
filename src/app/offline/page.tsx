import Link from "next/link";
import { WifiOff } from "lucide-react";
import { BloodConnectLogo } from "@/components/Logo";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7F5F2] px-5 text-center">
      <BloodConnectLogo href="/" />
      <div className="bc-card-elevated mt-8 max-w-md bg-white p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6E4E6] text-[#751D29]">
          <WifiOff className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-[24px] font-bold text-[#19283E]">
          You are offline
        </h1>
        <p className="mt-2 text-[15px] text-[#526074]">
          BloodConnect cannot reach live stock or request records right now.
          Offline views must not be relied on as current availability.
        </p>
        <p className="mt-3 text-[14px] font-semibold text-[#751D29]">
          Need urgent care? Contact your hospital directly.
        </p>
        <div className="mt-6">
          <Link href="/" className="bc-btn-primary w-full">
            Retry homepage
          </Link>
        </div>
      </div>
    </main>
  );
}
