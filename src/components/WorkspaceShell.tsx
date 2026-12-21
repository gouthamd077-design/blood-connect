"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { BloodConnectLogo } from "./Logo";
import { NotificationsBell } from "./NotificationsBell";
import type { SessionUser } from "@/lib/types";

const ROLE_LABELS: Record<string, string> = {
  donor: "Donor workspace",
  patient: "Patient & caregiver",
  hospital: "Hospital workspace",
  blood_bank: "Blood bank workspace",
  admin: "Administrator console",
};

export function WorkspaceShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5F2]">
      <header className="sticky top-0 z-40 border-b border-[#E5E0D8] bg-white">
        <div className="bc-container flex min-h-[70px] items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <BloodConnectLogo href="/" size="sm" />
            <span className="hidden h-5 w-px bg-[#E5E0D8] sm:inline-block" />
            <span className="hidden truncate text-[14px] font-semibold text-[#526074] sm:inline-block">
              {ROLE_LABELS[user.role] ?? user.role}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/find-blood"
              className="hidden rounded-lg px-3 py-2 text-[14px] font-medium text-[#19283E] hover:bg-[#F7F5F2] md:inline-flex"
            >
              Find blood
            </Link>
            <NotificationsBell />
            <div className="hidden text-right sm:block">
              <p className="text-[13px] font-semibold text-[#19283E] leading-tight">
                {user.displayName}
              </p>
              <p className="text-[12px] text-[#526074] leading-tight">
                {user.email}
              </p>
            </div>
            <span
              className="max-w-[110px] truncate text-[12px] font-semibold text-[#19283E] sm:hidden"
              title={user.displayName}
            >
              {user.displayName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D0C9BE] bg-white px-3 text-[13px] font-semibold text-[#19283E] hover:bg-[#F7F5F2]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="bc-container flex-1 py-7 md:py-10">
        {children}
      </main>
    </div>
  );
}
