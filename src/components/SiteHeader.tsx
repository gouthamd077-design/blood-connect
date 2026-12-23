"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, X } from "lucide-react";
import { BloodConnectLogo } from "./Logo";
import type { SessionUser } from "@/lib/types";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/demo", label: "Mandya Demo" },
  { href: "/request-blood", label: "Request Blood" },
  { href: "/donate", label: "Donate Blood" },
  { href: "/blood-banks", label: "Blood Banks" },
  { href: "/camps", label: "Donation Camps" },
  { href: "/my-requests", label: "My Requests" },
];

const LOGIN_ROLES = [
  { href: "/login?role=donor", label: "Donor Login" },
  { href: "/login?role=patient", label: "Patient / Requester Login" },
  { href: "/login?role=hospital", label: "Hospital Login" },
  { href: "/login?role=blood_bank", label: "Blood Bank Login" },
  { href: "/login?role=admin", label: "Admin / Owner Login" },
];

export function SiteHeader({ user }: { user: SessionUser | null }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
      <div className="bc-container flex min-h-[72px] items-center justify-between gap-3">
        <BloodConnectLogo href="/" />

        {/* Desktop navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-5 lg:flex"
        >
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-[14px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? "text-[#C8102E]"
                    : "text-[#172033] hover:text-[#C8102E]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Actions: Persistent Request Blood + Login/Register role dropdown */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <Link
            href={user ? "/dashboard/patient" : "/login?role=patient&next=/dashboard/patient"}
            className="bc-btn-primary !min-h-[42px] !px-4 !text-[13px] whitespace-nowrap"
          >
            Request Blood
          </Link>

          {user ? (
            <Link
              href="/dashboard"
              className="inline-flex max-w-[180px] items-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-[13px] font-semibold text-[#172033] hover:border-[#C8102E]"
              title={`Signed in as ${user.displayName} (${user.email})`}
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FFF1F2] text-[11px] font-bold text-[#C8102E]">
                {user.displayName.trim().charAt(0).toUpperCase() || "U"}
              </span>
              <span className="truncate">{user.displayName}</span>
            </Link>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setLoginOpen((o) => !o)}
                onBlur={(e) => {
                  if (!e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) {
                    setLoginOpen(false);
                  }
                }}
                aria-expanded={loginOpen}
                aria-haspopup="menu"
                className="bc-btn-neutral !min-h-[42px] !px-3.5 !text-[13px] whitespace-nowrap"
              >
                Login / Register
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${loginOpen ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {loginOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-1.5 shadow-xl"
                >
                  <p className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                    Sign in by role
                  </p>
                  {LOGIN_ROLES.map((item) => (
                    <Link
                      key={item.href}
                      role="menuitem"
                      href={item.href}
                      onClick={() => setLoginOpen(false)}
                      className="block rounded-xl px-3 py-2 text-[13px] font-semibold text-[#172033] hover:bg-[#FFF1F2] hover:text-[#C8102E]"
                    >
                      {item.label}
                    </Link>
                  ))}
                  <div className="my-1 border-t border-[#E5E7EB]" />
                  <Link
                    role="menuitem"
                    href="/register?role=donor"
                    onClick={() => setLoginOpen(false)}
                    className="block rounded-xl bg-[#FFF1F2] px-3 py-2 text-center text-[13px] font-bold text-[#C8102E] hover:bg-[#FFE4E6]"
                  >
                    Create Account / Register
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-drawer"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[14px] font-semibold text-[#172033] lg:hidden"
        >
          {menuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
          <span>Menu</span>
        </button>
      </div>

      {/* Persistent Mobile Emergency Action Bar */}
      <div className="border-t border-[#F1F5F9] bg-[#F8FAFC] lg:hidden">
        <div className="bc-container grid grid-cols-2 gap-2.5 py-2">
          <Link
            href={user ? "/dashboard/patient" : "/login?role=patient&next=/dashboard/patient"}
            className="bc-btn-primary !min-h-[42px] !px-3 !text-[13px]"
          >
            Request Blood
          </Link>
          <Link
            href="/find-blood"
            className="bc-btn-secondary !min-h-[42px] !px-3 !text-[13px]"
          >
            Find Blood
          </Link>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {menuOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation menu"
          className="border-t border-[#E5E7EB] bg-white lg:hidden"
        >
          <div className="bc-container flex flex-col py-3">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-semibold ${
                  pathname === item.href
                    ? "bg-[#FFF1F2] text-[#C8102E]"
                    : "text-[#172033] hover:bg-[#F8FAFC]"
                }`}
              >
                {item.label}
              </Link>
            ))}

            <div className="mt-2 border-t border-[#E5E7EB] pt-3 space-y-2">
              {user ? (
                <Link
                  href="/dashboard"
                  onClick={() => setMenuOpen(false)}
                  className="bc-btn-primary w-full"
                >
                  Open dashboard ({user.displayName})
                </Link>
              ) : (
                <>
                  <p className="px-3 text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                    Login options
                  </p>
                  <div className="grid grid-cols-1 gap-1">
                    {LOGIN_ROLES.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMenuOpen(false)}
                        className="rounded-xl px-3 py-2 text-[14px] font-semibold text-[#172033] hover:bg-[#FFF1F2]"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                  <Link
                    href="/register"
                    onClick={() => setMenuOpen(false)}
                    className="bc-btn-secondary w-full"
                  >
                    Create Account
                  </Link>
                </>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
