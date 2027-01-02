"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Crosshair, Heart, MapPin } from "lucide-react";
import {
  BLOOD_GROUPS,
  KARNATAKA_DISTRICTS,
  formatBloodGroup,
} from "@/lib/domain/blood";
import type { BloodGroup, DonorProfile } from "@/lib/types";

export function DonorRegisterForm({
  defaultName,
  defaultPhone,
  defaultEmail,
  existingProfile,
  passedEligibility,
}: {
  defaultName: string;
  defaultPhone: string;
  defaultEmail: string;
  existingProfile: DonorProfile | null;
  passedEligibility: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(existingProfile?.name ?? defaultName);
  const [age, setAge] = useState(existingProfile?.age ? String(existingProfile.age) : "");
  const [gender, setGender] = useState(existingProfile?.gender ?? "");
  const [phone, setPhone] = useState(existingProfile?.phone ?? defaultPhone);
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | "">(
    existingProfile?.bloodGroup ?? ""
  );
  const [stateName, setStateName] = useState("Karnataka");
  const [district, setDistrict] = useState(existingProfile?.city ?? "");
  const [locality, setLocality] = useState(existingProfile?.locality ?? "");
  const [lat, setLat] = useState(
    existingProfile?.location?.lat ? String(existingProfile.location.lat) : ""
  );
  const [lng, setLng] = useState(
    existingProfile?.location?.lng ? String(existingProfile.location.lng) : ""
  );
  const [firstTimeDonor, setFirstTimeDonor] = useState(
    existingProfile ? !existingProfile.lastDonationDate : true
  );
  const [lastDonationDate, setLastDonationDate] = useState(
    existingProfile?.lastDonationDate ?? ""
  );
  const [available, setAvailable] = useState(existingProfile?.available ?? true);
  const [consent, setConsent] = useState(existingProfile?.locationConsent ?? true);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function useCurrentGps() {
    setGpsMsg(null);
    setError(null);
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setError("Geolocation is not supported by this browser. Enter coordinates manually.");
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude.toFixed(5);
        const nextLng = pos.coords.longitude.toFixed(5);
        setLat(nextLat);
        setLng(nextLng);
        setGpsMsg(`GPS captured: ${nextLat}, ${nextLng}`);
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setError("Could not detect GPS location. Enable location permission or select your district.");
      },
      { enableHighAccuracy: true, timeout: 12_000 }
    );
  }

  function handleDistrictChange(val: string) {
    setDistrict(val);
    const match = KARNATAKA_DISTRICTS.find((d) => d.name === val);
    if (match && (!lat || !lng)) {
      setLat(String(match.lat));
      setLng(String(match.lng));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    if (!bloodGroup) {
      setError("Select your blood group.");
      return;
    }
    if (!district.trim()) {
      setError("Select or enter your district.");
      return;
    }
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (
      !lat.trim() ||
      !lng.trim() ||
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      Math.abs(parsedLat) > 90 ||
      Math.abs(parsedLng) > 180
    ) {
      setError("Capture your current GPS location or select a district to set valid coordinates.");
      return;
    }
    if (!consent) {
      setError("Please confirm consent to donor discovery and contact sharing.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/donor/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          age: Number(age),
          gender: gender || undefined,
          phone: phone.trim(),
          bloodGroup,
          state: stateName.trim() || "Karnataka",
          city: district.trim(),
          locality: locality.trim() || district.trim(),
          lat: parsedLat,
          lng: parsedLng,
          firstTimeDonor,
          lastDonationDate: firstTimeDonor ? undefined : lastDonationDate || undefined,
          available,
          locationConsent: consent,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save your donor profile.");
        return;
      }
      setSaved(true);
      // Always navigate directly to the Donor Dashboard (never to Request Blood!)
      window.setTimeout(() => {
        router.push("/dashboard/donor");
        router.refresh();
      }, 1500);
    } catch {
      setError("Network error while saving donor profile.");
    } finally {
      setSubmitting(false);
    }
  }

  if (saved) {
    return (
      <div className="bc-card-elevated mx-auto max-w-xl bg-white p-8 text-center space-y-4">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
          <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
        </div>
        <h1 className="text-[26px] font-extrabold text-[#0F172A]">
          Successfully Registered as a Donor
        </h1>
        <p className="text-[14px] text-[#475569]">
          Your donor profile ({defaultEmail}) is saved in the shared BloodConnect
          database. Redirecting to your Donor Dashboard…
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link href="/dashboard/donor" className="bc-btn-primary">
            Open Donor Dashboard
          </Link>
          <button
            type="button"
            onClick={() => setSaved(false)}
            className="bc-btn-neutral"
          >
            Edit Donor Profile
          </button>
          <Link href="/find-blood" className="bc-btn-secondary">
            Find Blood
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bc-card-elevated mx-auto max-w-2xl bg-white p-6 md:p-8 space-y-5"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
          <Heart className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <span className="inline-flex rounded-full bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#15803D]">
            {passedEligibility ? "Preliminary Eligibility Passed" : "Donate Blood Form"}
          </span>
          <h1 className="mt-1 text-[24px] font-extrabold text-[#0F172A]">
            {existingProfile ? "Edit Donor Profile" : "Register as a Blood Donor"}
          </h1>
          <p className="text-[13px] text-[#64748B]">
            This is a dedicated voluntary donor profile — separate from Request Blood.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="dr-name" className="mb-1 block text-[13px] font-semibold">
            Full Name *
          </label>
          <input
            id="dr-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bc-input"
          />
        </div>
        <div>
          <label htmlFor="dr-phone" className="mb-1 block text-[13px] font-semibold">
            Phone Number *
          </label>
          <input
            id="dr-phone"
            required
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 90000 00000"
            className="bc-input"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="dr-age" className="mb-1 block text-[13px] font-semibold">
            Age *
          </label>
          <input
            id="dr-age"
            required
            type="number"
            min={18}
            max={65}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="18–65"
            className="bc-input"
          />
        </div>
        <div>
          <label htmlFor="dr-gender" className="mb-1 block text-[13px] font-semibold">
            Gender *
          </label>
          <select
            id="dr-gender"
            required
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            className="bc-input"
          >
            <option value="">Select gender</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other / Prefer not to say</option>
          </select>
        </div>
        <div>
          <label htmlFor="dr-bg" className="mb-1 block text-[13px] font-semibold">
            Blood Group *
          </label>
          <select
            id="dr-bg"
            required
            value={bloodGroup}
            onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
            className="bc-input"
          >
            <option value="">Select group</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {formatBloodGroup(bg)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="dr-state" className="mb-1 block text-[13px] font-semibold">
            State *
          </label>
          <input
            id="dr-state"
            required
            value={stateName}
            onChange={(e) => setStateName(e.target.value)}
            className="bc-input"
          />
        </div>
        <div>
          <label htmlFor="dr-district" className="mb-1 block text-[13px] font-semibold">
            District *
          </label>
          <select
            id="dr-district"
            required
            value={district}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className="bc-input"
          >
            <option value="">Select district</option>
            {KARNATAKA_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dr-locality" className="mb-1 block text-[13px] font-semibold">
            Locality / Town
          </label>
          <input
            id="dr-locality"
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
            placeholder="e.g. Subhash Nagar"
            className="bc-input"
          />
        </div>
      </div>

      {/* GPS Location */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-bold text-[#0F172A]">
            <MapPin className="mr-1 inline h-4 w-4 text-[#DC2626]" />
            Current GPS Location *
          </span>
          <button
            type="button"
            disabled={gpsLoading}
            onClick={useCurrentGps}
            className="bc-btn-primary !bg-[#2563EB] !border-[#2563EB] !min-h-[38px] !px-3.5 !text-[12px]"
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            {gpsLoading ? "Detecting GPS…" : "Use My Current Location"}
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="number"
            step="any"
            required
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            placeholder="Latitude (e.g. 12.5218)"
            aria-label="Latitude"
            className="bc-input !min-h-[42px]"
          />
          <input
            type="number"
            step="any"
            required
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            placeholder="Longitude (e.g. 76.8951)"
            aria-label="Longitude"
            className="bc-input !min-h-[42px]"
          />
        </div>
        {gpsMsg && <p className="text-[12px] font-semibold text-[#15803D]">{gpsMsg}</p>}
      </div>

      {/* Last Donation Date + First-time Donor */}
      <div className="space-y-2.5">
        <label className="flex items-center gap-2 text-[14px] font-semibold text-[#0F172A] cursor-pointer">
          <input
            type="checkbox"
            checked={firstTimeDonor}
            onChange={(e) => {
              setFirstTimeDonor(e.target.checked);
              if (e.target.checked) setLastDonationDate("");
            }}
            className="h-4 w-4 accent-[#DC2626]"
          />
          First-time donor (no previous donation)
        </label>
        {!firstTimeDonor && (
          <div>
            <label htmlFor="dr-last-date" className="mb-1 block text-[13px] font-semibold">
              Last Donation Date
            </label>
            <input
              id="dr-last-date"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              value={lastDonationDate}
              onChange={(e) => setLastDonationDate(e.target.value)}
              className="bc-input max-w-xs"
            />
          </div>
        )}
      </div>

      {/* Availability Toggle + Consent */}
      <div className="space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span>
            <span className="block text-[14px] font-bold text-[#0F172A]">
              Available to Donate
            </span>
            <span className="block text-[12px] text-[#64748B]">
              Turn ON to appear in nearby matching donor searches.
            </span>
          </span>
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => setAvailable(e.target.checked)}
            className="h-5 w-5 accent-[#16A34A]"
          />
        </label>

        <label className="flex items-start gap-2.5 border-t border-[#E2E8F0] pt-3 text-[13px] text-[#334155] cursor-pointer">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#DC2626]"
          />
          <span>
            I consent to donor discovery within matching search radii (exact GPS
            coordinates and phone number remain private until hospital
            verification and my acceptance).
          </span>
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-[#FEF2F2] px-4 py-2.5 text-[13px] font-semibold text-[#991B1B]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Link href="/donate" className="bc-btn-neutral">
          ← Back
        </Link>
        <button type="submit" disabled={submitting} className="bc-btn-primary">
          {submitting
            ? "Saving Donor Profile…"
            : existingProfile
              ? "Save Donor Profile"
              : "Register as a Donor"}
        </button>
      </div>
    </form>
  );
}
