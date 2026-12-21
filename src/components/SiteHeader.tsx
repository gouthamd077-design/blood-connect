"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { BloodConnectLogo } from "./Logo";
import type { SessionUser } from "@/lib/types";

const SECONDARY_LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/eligibility", label: "Eligibility" },
  { href: "/blood-banks", label: "Blood banks" },
];

const MOBILE_MENU_LINKS = [
  { href: "/find-blood", label: "Find blood" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/eligibility", label: "Eligibility & pre-check" },
  { href: "/blood-banks", label: "Nearby blood banks" },
  { href: "/awareness", label: "Donor awareness" },
  { href: "/about", label: "About" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader({ user }: { user: SessionUser | null }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E0D8] bg-white/95 backdrop-blur-sm">
      <div className="bc-container flex min-h-[72px] items-center justify-between gap-3">
        <BloodConnectLogo href="/" />

        {/* Desktop navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {SECONDARY_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-[15px] font-medium transition-colors ${
                  active
                    ? "text-[#BE2142]"
                    : "text-[#19283E] hover:text-[#BE2142]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <span
                className="inline-flex max-w-[180px] items-center gap-2 rounded-full border border-[#E5E0D8] bg-[#FCFBF9] px-3 py-1.5 text-[13px] font-semibold text-[#19283E]"
                title={`Signed in as ${user.displayName} (${user.email})`}
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FAE8EC] text-[11px] font-bold text-[#BE2142]">
                  {user.displayName.trim().charAt(0).toUpperCase() || "U"}
                </span>
                <span className="truncate">{user.displayName}</span>
              </span>
              <Link
                href="/dashboard"
                className="bc-btn-primary !min-h-[44px] !px-5 !text-[14px]"
              >
                Open dashboard
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="text-[15px] font-medium text-[#19283E] hover:text-[#BE2142] px-2 py-2 rounded-lg"
              >
                Sign in
              </Link>
              <Link
                href="/register?role=donor"
                className="bc-btn-primary !min-h-[44px] !px-5 !text-[14px]"
              >
                Become a donor
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-drawer"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D0C9BE] bg-white px-3 text-[14px] font-semibold text-[#19283E] md:hidden"
        >
          {menuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
          <span>Menu</span>
        </button>
      </div>

      {/* Mobile primary actions bar — always keeps both primary actions visible */}
      <div className="border-t border-[#F0EDE8] bg-[#FCFBF9] md:hidden">
        <div className="bc-container grid grid-cols-2 gap-2.5 py-2.5">
          <Link
            href="/find-blood"
            className="bc-btn-primary !min-h-[44px] !px-3 !text-[14px]"
          >
            Find blood
          </Link>
          <Link
            href="/register?role=donor"
            className="bc-btn-secondary !min-h-[44px] !px-3 !text-[14px]"
          >
            Become a donor
          </Link>
        </div>
      </div>

      {/* Mobile secondary navigation drawer */}
      {menuOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation menu"
          className="border-t border-[#E5E0D8] bg-white md:hidden"
        >
          <div className="bc-container flex flex-col py-3">
            {MOBILE_MENU_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`flex min-h-[48px] items-center rounded-xl px-3 text-[16px] font-medium ${
                  pathname === item.href
                    ? "bg-[#FAE8EC] text-[#BE2142]"
                    : "text-[#19283E] hover:bg-[#F7F5F2]"
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 border-t border-[#E5E0D8] pt-3">
              {user ? (
                <Link
                  href="/dashboard"
                  onClick={() => setMenuOpen(false)}
                  className="bc-btn-primary w-full"
                >
                  Open dashboard ({user.displayName})
                </Link>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="bc-btn-neutral w-full"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
