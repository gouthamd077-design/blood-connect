"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Compass, Home, ListChecks, User } from "lucide-react";

const TABS = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/explore", label: "Explore", Icon: Compass },
  { href: "/my-requests", label: "My Requests", Icon: ListChecks },
  { href: "/notifications", label: "Alerts", Icon: Bell },
  { href: "/profile", label: "Profile", Icon: User },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();
  if (pathname === "/login" || pathname === "/register" || pathname === "/onboarding") {
    return null;
  }

  return (
    <nav
      aria-label="Mobile app bottom navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-md lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="grid grid-cols-5">
        {TABS.map(({ href, label, Icon }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                active ? "text-[#DC2626]" : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <Icon
                className={`h-5 w-5 ${active ? "stroke-[2.5]" : ""}`}
                aria-hidden="true"
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
