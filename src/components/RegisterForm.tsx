"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Droplet, Heart, Users, AlertCircle } from "lucide-react";
import {
  BLOOD_GROUPS,
  MANDYA_CENTER,
  MANDYA_LOCALITIES,
  formatBloodGroup,
} from "@/lib/domain/blood";
import type { GeoPoint } from "@/lib/types";
import { MandyaMap } from "./MandyaMap";

type RegisterRole = "donor" | "patient" | "hospital" | "blood_bank";

const ROLES: Array<{
  id: RegisterRole;
  label: string;
  desc: string;
  Icon: typeof Heart;
}> = [
  {
    id: "donor",
    label: "Donor",
    desc: "Offer voluntary availability and respond privately",
    Icon: Heart,
  },
  {
    id: "patient",
    label: "Patient or caregiver",
    desc: "Raise one request and follow responses",
    Icon: Users,
  },
  {
    id: "hospital",
    label: "Hospital",
    desc: "Starts pending verification before stock edits",
    Icon: Building2,
  },
  {
    id: "blood_bank",
    label: "Blood bank",
    desc: "Publish timestamped stock after verification",
    Icon: Droplet,
  },
];

export function RegisterForm({ initialRole = "patient" }: { initialRole?: string }) {
  const router = useRouter();
  const validInitial: RegisterRole =
    initialRole === "donor" ||
    initialRole === "hospital" ||
    initialRole === "blood_bank"
      ? initialRole
      : "patient";

  const [role, setRole] = useState<RegisterRole>(validInitial);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [locality, setLocality] = useState("Mandya City");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [age, setAge] = useState("");
  const [locationConsent, setLocationConsent] = useState(true);
  const [preferredContact, setPreferredContact] = useState<"phone" | "email" | "sms">("phone");

  // Institution onboarding fields
  const [legalName, setLegalName] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [address, setAddress] = useState("");
  const [hours, setHours] = useState("24 hours");
  const [pin, setPin] = useState<GeoPoint>(MANDYA_CENTER);
  const [evidenceFile, setEvidenceFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      setEvidenceFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Evidence file must be under 5 MB.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const base64 = result.includes(",") ? result.split(",")[1]! : result;
      setEvidenceFile({
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        base64,
      });
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const locMatch = MANDYA_LOCALITIES.find((l) => l.name === locality);
      const isInst = role === "hospital" || role === "blood_bank";
      const payload = {
        role,
        displayName,
        email,
        password,
        phone,
        city: "Mandya",
        locality,
        consentAccepted,
        ...(role === "donor"
          ? {
              bloodGroup,
              age: age ? Number(age) : undefined,
              locationConsent,
              preferredContact,
              lat: locMatch?.lat ?? MANDYA_CENTER.lat,
              lng: locMatch?.lng ?? MANDYA_CENTER.lng,
            }
          : {}),
        ...(isInst
          ? {
              legalName,
              registrationNumber,
              address,
              hours,
              lat: pin.lat,
              lng: pin.lng,
              evidenceFileName: evidenceFile?.name,
              evidenceMimeType: evidenceFile?.mimeType,
              evidenceBase64: evidenceFile?.base64,
            }
          : {}),
      };

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        error?: string;
        redirectTo?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not create your account. Check your entries.");
        return;
      }

      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Could not reach the registration service. Please retry.");
    } finally {
      setSubmitting(false);
    }
  }

  const isInstitution = role === "hospital" || role === "blood_bank";

  return (
    <form onSubmit={handleSubmit} className="bc-card-elevated bg-white p-6 sm:p-9 space-y-6">
      <div>
        <h1 className="text-[28px] font-extrabold tracking-[-0.02em] text-[#19283E]">
          Create your account
        </h1>
        <p className="mt-1 text-[15px] text-[#526074]">
          Choose how you will use BloodConnect. Administrator accounts are
          provisioned privately.
        </p>
      </div>

      {/* Role selector */}
      <fieldset>
        <legend className="mb-2.5 text-[14px] font-semibold text-[#19283E]">
          Account role
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {ROLES.map((r) => {
            const active = role === r.id;
            const Icon = r.Icon;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setRole(r.id)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? "border-[#BE2142] bg-[#FCF6F5]"
                    : "border-[#D0C9BE] bg-white hover:border-[#BE2142]"
                }`}
              >
                <Icon
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    active ? "text-[#BE2142]" : "text-[#526074]"
                  }`}
                  aria-hidden="true"
                />
                <span>
                  <span className="block text-[15px] font-semibold text-[#19283E]">
                    {r.label}
                  </span>
                  <span className="block text-[13px] text-[#526074]">
                    {r.desc}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {role === "donor" && (
        <div className="rounded-xl bg-[#FDF2DC] border border-[#E8D2A3] p-3.5 text-[13px] text-[#734809]">
          Before confirming availability, we recommend completing the{" "}
          <Link href="/eligibility" className="font-semibold underline">
            English/Kannada donor education guide and pre-check
          </Link>
          .
        </div>
      )}

      {/* Common account details */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="reg-name" className="mb-1.5 block text-[14px] font-semibold">
            {isInstitution ? "Representative full name" : "Full name"}
          </label>
          <input
            id="reg-name"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="bc-input"
            placeholder="Asha Kumari"
          />
        </div>
        <div>
          <label htmlFor="reg-phone" className="mb-1.5 block text-[14px] font-semibold">
            Phone number
          </label>
          <input
            id="reg-phone"
            required
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="bc-input"
            placeholder="+91 90000 00000"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="reg-email" className="mb-1.5 block text-[14px] font-semibold">
            Email address
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="bc-input"
            placeholder="you@example.com"
          />
        </div>
        <div>
          <label htmlFor="reg-password" className="mb-1.5 block text-[14px] font-semibold">
            Password (min. 8 characters)
          </label>
          <input
            id="reg-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="bc-input"
            placeholder="Create a strong password"
          />
        </div>
      </div>

      {/* Donor specific fields */}
      {role === "donor" && (
        <div className="space-y-4 rounded-2xl border border-[#E5E0D8] bg-[#FCFBF9] p-4 sm:p-5">
          <h2 className="text-[16px] font-bold text-[#19283E]">
            Donor preferences
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="reg-bg" className="mb-1.5 block text-[14px] font-semibold">
                Blood group
              </label>
              <select
                id="reg-bg"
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
            <div>
              <label htmlFor="reg-age" className="mb-1.5 block text-[14px] font-semibold">
                Age (18–65)
              </label>
              <input
                id="reg-age"
                type="number"
                min={18}
                max={65}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="bc-input"
                placeholder="25"
              />
            </div>
            <div>
              <label htmlFor="reg-pref" className="mb-1.5 block text-[14px] font-semibold">
                Preferred contact
              </label>
              <select
                id="reg-pref"
                value={preferredContact}
                onChange={(e) =>
                  setPreferredContact(e.target.value as "phone" | "email" | "sms")
                }
                className="bc-input"
              >
                <option value="phone">Phone call</option>
                <option value="sms">SMS</option>
                <option value="email">Email</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="reg-loc" className="mb-1.5 block text-[14px] font-semibold">
              Locality (kept private on the server)
            </label>
            <select
              id="reg-loc"
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              className="bc-input"
            >
              {MANDYA_LOCALITIES.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-2.5 text-[14px] text-[#526074]">
            <input
              type="checkbox"
              checked={locationConsent}
              onChange={(e) => setLocationConsent(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#BE2142]"
            />
            <span>
              Allow server-side distance matching within 5, 10, or 25 km. My
              coordinates remain private and are never shown to requesters.
            </span>
          </label>
        </div>
      )}

      {/* Institution onboarding fields */}
      {isInstitution && (
        <div className="space-y-4 rounded-2xl border border-[#E5E0D8] bg-[#FCFBF9] p-4 sm:p-5">
          <div>
            <h2 className="text-[16px] font-bold text-[#19283E]">
              Institution verification details
            </h2>
            <p className="mt-0.5 text-[13px] text-[#526074]">
              New institutions start in <strong>Pending verification</strong>.
              Stock edits and clinical actions remain blocked until reviewed by
              an administrator.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="inst-legal" className="mb-1.5 block text-[14px] font-semibold">
                Legal name
              </label>
              <input
                id="inst-legal"
                required
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                className="bc-input"
                placeholder="Example Hospital / Blood Centre"
              />
            </div>
            <div>
              <label htmlFor="inst-reg" className="mb-1.5 block text-[14px] font-semibold">
                Registration / licence number
              </label>
              <input
                id="inst-reg"
                required
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                className="bc-input"
                placeholder="KA-MDY-..."
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="inst-addr" className="mb-1.5 block text-[14px] font-semibold">
                Full address
              </label>
              <input
                id="inst-addr"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="bc-input"
                placeholder="Street, locality, Mandya 571401"
              />
            </div>
            <div>
              <label htmlFor="inst-hours" className="mb-1.5 block text-[14px] font-semibold">
                Operating hours
              </label>
              <input
                id="inst-hours"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="bc-input"
                placeholder="24 hours"
              />
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[14px] font-semibold text-[#19283E]">
              Confirm map pin
            </p>
            <MandyaMap
              pickerMode
              selectedPin={pin}
              onSelectPin={setPin}
              heightClass="h-[240px]"
            />
          </div>

          <div>
            <label htmlFor="inst-evidence" className="mb-1.5 block text-[14px] font-semibold">
              Private verification evidence (optional PDF/JPG/PNG/TXT, max 5 MB)
            </label>
            <input
              id="inst-evidence"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.txt"
              onChange={handleFileChange}
              className="block w-full text-[14px] text-[#526074] file:mr-3 file:rounded-lg file:border file:border-[#D0C9BE] file:bg-white file:px-3.5 file:py-2 file:text-[14px] file:font-semibold file:text-[#19283E]"
            />
            {evidenceFile && (
              <p className="mt-1 text-[12px] text-[#18834B]">
                Attached: {evidenceFile.name} (stored privately for admin review)
              </p>
            )}
          </div>
        </div>
      )}

      {/* Consent checkbox */}
      <label className="flex items-start gap-2.5 text-[14px] text-[#19283E]">
        <input
          type="checkbox"
          required
          checked={consentAccepted}
          onChange={(e) => setConsentAccepted(e.target.checked)}
          className="mt-1 h-4 w-4 accent-[#BE2142]"
        />
        <span>
          I agree to the{" "}
          <Link href="/privacy" className="font-semibold text-[#BE2142] underline">
            Privacy notice
          </Link>{" "}
          and{" "}
          <Link href="/terms" className="font-semibold text-[#BE2142] underline">
            Terms of use
          </Link>
          , and understand BloodConnect does not replace medical screening.
        </span>
      </label>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#E5B8C0] bg-[#FCF6F5] px-3.5 py-2.5 text-[14px] font-medium text-[#751D29]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE2142]" />
          <span>{error}</span>
        </div>
      )}

      <button type="submit" disabled={submitting} className="bc-btn-primary w-full">
        {submitting ? "Creating account…" : "Create account"}
      </button>

      <p className="text-center text-[14px] text-[#526074]">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-[#BE2142] hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
