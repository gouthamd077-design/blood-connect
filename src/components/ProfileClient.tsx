"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Bell,
  Calendar,
  ChevronRight,
  Droplet,
  Globe,
  Heart,
  HelpCircle,
  History,
  Info,
  ListChecks,
  LogOut,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import type { DonorProfile, SessionUser } from "@/lib/types";
import type { AppLanguage } from "@/lib/i18n/translations";
import { formatBloodGroup } from "@/lib/domain/blood";
import { StatusBadge } from "./StatusBadge";

export function ProfileClient({
  user,
  phone: initialPhone,
  donorProfile,
  certificateCount,
  requestCount,
  campRegistrations,
}: {
  user: SessionUser;
  phone: string;
  donorProfile: DonorProfile | null;
  certificateCount: number;
  requestCount: number;
  savedBanks: Array<{ id: string; bank_name: string; district?: string; state?: string }>;
  campRegistrations: Array<{ id: string; camp_id: string; qr_token: string; status: string }>;
}) {
  const router = useRouter();
  const [name, setName] = useState(user.displayName);
  const [phone, setPhone] = useState(initialPhone);
  const [language, setLanguage] = useState<AppLanguage>("en");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [availBusy, setAvailBusy] = useState(false);
  const [available, setAvailable] = useState(
    Boolean(donorProfile?.available && !donorProfile?.pausedByDonor)
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function toggleAvailability() {
    if (!donorProfile || availBusy) return;
    setAvailBusy(true);
    setMsg(null);
    setErr(null);
    const nextAvailable = !available;
    try {
      const res = await fetch("/api/donor/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: nextAvailable ? "confirm_availability" : "pause_availability",
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not update availability.");
      setAvailable(nextAvailable);
      setMsg(
        nextAvailable
          ? "Availability enabled. You can now receive nearby verified requests."
          : "Availability paused. You will not appear in active donor searches."
      );
      router.refresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not update availability.");
    } finally {
      setAvailBusy(false);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: name, phone, language }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not update profile.");
      setMsg("Profile updated.");
      setEditing(false);
      router.refresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const menuLinks = [
    { href: "/profile", label: "My Profile", Icon: UserIcon },
    { href: "/donate", label: "Donate Blood", Icon: Heart },
    { href: "/request-blood", label: "Request Blood", Icon: Droplet },
    { href: "/my-requests", label: `My Blood Requests (${requestCount})`, Icon: ListChecks },
    { href: "/dashboard/donor", label: `My Donation History (${certificateCount})`, Icon: History },
    { href: "/notifications", label: "Notifications", Icon: Bell },
    { href: "/eligibility", label: "Eligibility Criteria Check", Icon: ShieldCheck },
    { href: "/camps", label: `Registered Donation Camps (${campRegistrations.length})`, Icon: Calendar },
    { href: "/dashboard/donor", label: `Donation Certificates (${certificateCount})`, Icon: Award },
    { href: "/privacy", label: "Privacy & Contact Preferences", Icon: ShieldCheck },
    { href: "/faq", label: "Help & Support (FAQ)", Icon: HelpCircle },
    { href: "/contact", label: "Report a Problem / Contact", Icon: HelpCircle },
    { href: "/about", label: "About BloodConnect", Icon: Info },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Profile Header */}
      <section className="bc-card-elevated bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[26px] font-extrabold text-[#DC2626]">
              {user.displayName.trim().charAt(0).toUpperCase() || <UserIcon className="h-7 w-7" />}
            </div>
            <div>
              <h1 className="text-[24px] font-extrabold text-[#0F172A]">
                {user.displayName}
              </h1>
              <p className="text-[14px] text-[#64748B]">{user.email}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <StatusBadge variant="neutral" label={user.role.replace(/_/g, " ")} />
                {donorProfile && (
                  <>
                    <span className="rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[12px] font-bold text-[#DC2626]">
                      {formatBloodGroup(donorProfile.bloodGroup)}
                    </span>
                    <StatusBadge
                      variant={
                        donorProfile.screeningStatus === "basic_criteria_satisfied"
                          ? "verified"
                          : "pending"
                      }
                      label={
                        donorProfile.screeningStatus === "basic_criteria_satisfied"
                          ? "Criteria passed"
                          : "Eligibility check needed"
                      }
                    />
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="bc-btn-neutral !min-h-[40px] !px-4 !text-[13px]"
          >
            {editing ? "Cancel" : "Edit Profile"}
          </button>
        </div>

        {editing && (
          <form onSubmit={saveProfile} className="mt-5 grid gap-4 border-t border-[#E2E8F0] pt-5 sm:grid-cols-3">
            <div>
              <label htmlFor="prof-name" className="mb-1 block text-[13px] font-semibold">
                Full name
              </label>
              <input
                id="prof-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="bc-input !min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="mb-1 block text-[13px] font-semibold">
                Phone number
              </label>
              <input
                id="prof-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="bc-input !min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="prof-lang" className="mb-1 block text-[13px] font-semibold">
                <Globe className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                Language
              </label>
              <select
                id="prof-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as AppLanguage)}
                className="bc-input !min-h-[44px]"
              >
                <option value="en">English</option>
                <option value="kn">ಕನ್ನಡ (Kannada)</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </div>
            <div className="sm:col-span-3 flex gap-2">
              <button type="submit" disabled={busy} className="bc-btn-primary !min-h-[42px] !text-[13px]">
                {busy ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        )}

        {msg && <p role="status" className="mt-3 text-[13px] font-semibold text-[#15803D]">{msg}</p>}
        {err && <p role="alert" className="mt-3 text-[13px] font-semibold text-[#B91C1C]">{err}</p>}
      </section>

      {/* Availability Toggle (unified personal account donor control) */}
      {user.role !== "hospital" && user.role !== "blood_bank" && user.role !== "admin" && (
        <section className="bc-card flex flex-wrap items-center justify-between gap-4 bg-white p-5">
          <div>
            <h2 className="text-[16px] font-bold text-[#0F172A]">
              Availability Toggle
            </h2>
            <p className="mt-0.5 text-[13px] text-[#64748B]">
              {donorProfile
                ? available
                  ? "You are currently marked available for matching verified blood requests."
                  : "You are paused and hidden from active donor searches."
                : "Complete the quick eligibility check and donor registration to go live."}
            </p>
          </div>
          {donorProfile ? (
            <button
              type="button"
              role="switch"
              aria-checked={available}
              disabled={availBusy}
              onClick={toggleAvailability}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 text-[13px] font-bold transition-colors cursor-pointer ${
                available
                  ? "bg-[#DCFCE7] text-[#15803D] hover:bg-[#BBF7D0]"
                  : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  available ? "bg-[#16A34A]" : "bg-[#94A3B8]"
                }`}
              />
              {availBusy ? "Updating…" : available ? "Available to Donate" : "Unavailable"}
            </button>
          ) : (
            <Link href="/eligibility" className="bc-btn-primary !min-h-[40px] !px-4 !text-[13px]">
              Register as a Donor
            </Link>
          )}
        </section>
      )}

      {/* Registered Camps QR Passes (when present) */}
      {campRegistrations.length > 0 && (
        <section className="bc-card bg-white p-5 space-y-2.5">
          <h2 className="text-[16px] font-bold text-[#0F172A]">
            Camp QR Entry Passes
          </h2>
          {campRegistrations.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[13px]"
            >
              <span>Camp ID: <strong>{r.camp_id}</strong></span>
              <span className="rounded-lg bg-[#0F172A] px-2.5 py-1 font-mono text-[12px] font-bold text-white">
                {r.qr_token}
              </span>
            </div>
          ))}
        </section>
      )}

      {/* Full Profile Menu */}
      <section className="bc-card overflow-hidden bg-white divide-y divide-[#F1F5F9]">
        {menuLinks.map(({ href, label, Icon }) => (
          <Link
            key={`${href}-${label}`}
            href={href}
            className="flex items-center justify-between gap-3 px-5 py-3.5 text-[14px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <span className="flex items-center gap-3">
              <Icon className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
              {label}
            </span>
            <ChevronRight className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
          </Link>
        ))}

        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left text-[14px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Logout
          </span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}
