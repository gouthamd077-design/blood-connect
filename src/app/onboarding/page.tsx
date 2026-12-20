"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BloodConnectLogo } from "@/components/Logo";
import { BLOOD_GROUPS, formatBloodGroup } from "@/lib/domain/blood";

export default function OnboardingPage() {
  const router = useRouter();
  const [role, setRole] = useState<"donor" | "patient" | "hospital" | "blood_bank">("patient");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          displayName,
          phone,
          city: "Mandya",
          consentAccepted,
          bloodGroup: role === "donor" ? bloodGroup : undefined,
          locationConsent: role === "donor",
        }),
      });
      const data = (await res.json()) as { error?: string; redirectTo?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not complete onboarding.");
        return;
      }
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Network error while saving onboarding.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7F5F2] px-5 py-10">
      <div className="mb-6">
        <BloodConnectLogo href="/" />
      </div>
      <form
        onSubmit={handleSubmit}
        className="bc-card-elevated w-full max-w-[480px] space-y-4 bg-white p-7"
      >
        <h1 className="text-[24px] font-extrabold text-[#19283E]">
          Complete your onboarding
        </h1>
        <p className="text-[14px] text-[#526074]">
          Choose your role and confirm consent before entering your dashboard.
        </p>

        <div>
          <label htmlFor="ob-role" className="mb-1.5 block text-[14px] font-semibold">
            Role
          </label>
          <select
            id="ob-role"
            value={role}
            onChange={(e) =>
              setRole(e.target.value as "donor" | "patient" | "hospital" | "blood_bank")
            }
            className="bc-input"
          >
            <option value="patient">Patient or caregiver</option>
            <option value="donor">Donor</option>
            <option value="hospital">Hospital</option>
            <option value="blood_bank">Blood bank</option>
          </select>
        </div>

        <div>
          <label htmlFor="ob-name" className="mb-1.5 block text-[14px] font-semibold">
            Full name
          </label>
          <input
            id="ob-name"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="bc-input"
          />
        </div>

        <div>
          <label htmlFor="ob-phone" className="mb-1.5 block text-[14px] font-semibold">
            Phone number
          </label>
          <input
            id="ob-phone"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="bc-input"
          />
        </div>

        {role === "donor" && (
          <div>
            <label htmlFor="ob-bg" className="mb-1.5 block text-[14px] font-semibold">
              Blood group
            </label>
            <select
              id="ob-bg"
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value)}
              className="bc-input"
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {formatBloodGroup(bg)}
                </option>
              ))}
            </select>
          </div>
        )}

        <label className="flex items-start gap-2 text-[14px] text-[#526074]">
          <input
            type="checkbox"
            required
            checked={consentAccepted}
            onChange={(e) => setConsentAccepted(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#BE2142]"
          />
          <span>I accept the privacy notice and terms of coordination use.</span>
        </label>

        {error && (
          <p role="alert" className="text-[14px] font-medium text-[#BE2142]">
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className="bc-btn-primary w-full">
          {loading ? "Saving…" : "Continue to workspace"}
        </button>
      </form>
    </main>
  );
}
