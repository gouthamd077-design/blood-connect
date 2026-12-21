"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Droplet, Heart, Users, AlertCircle } from "lucide-react";
import {
  BLOOD_GROUPS,
  KARNATAKA_DISTRICTS,
  MANDYA_LOCALITIES,
  findPlaceByName,
  formatBloodGroup,
} from "@/lib/domain/blood";
import type { GeoPoint } from "@/lib/types";
import { MandyaMap } from "./MandyaMap";

const KARNATAKA_VIEWPORT: GeoPoint = { lat: 13.5, lng: 76.4 };

function findExactPlace(value: string) {
  const norm = value.trim().toLowerCase();
  if (!norm) return null;
  const all = [...MANDYA_LOCALITIES, ...KARNATAKA_DISTRICTS];
  return (
    all.find(
      (p) => p.name.toLowerCase() === norm || p.labelKn === value.trim()
    ) ?? null
  );
}

function defaultCityForPlace(placeName: string): string {
  return MANDYA_LOCALITIES.some((l) => l.name === placeName)
    ? "Mandya"
    : placeName;
}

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
  const [city, setCity] = useState("");
  const [locality, setLocality] = useState("");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [age, setAge] = useState("");
  const [locationConsent, setLocationConsent] = useState(true);
  const [preferredContact, setPreferredContact] = useState<"phone" | "email" | "sms">("phone");

  // Institution onboarding fields
  const [legalName, setLegalName] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [address, setAddress] = useState("");
  const [hours, setHours] = useState("24 hours");

  // Explicit pin / coordinate state (never silently defaulted to Mandya)
  const [pin, setPin] = useState<GeoPoint | null>(null);
  const [pinSource, setPinSource] = useState<"none" | "preset" | "manual">("none");
  const [mapCenter, setMapCenter] = useState<GeoPoint>(KARNATAKA_VIEWPORT);
  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");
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

  function handlePresetSelect(val: string) {
    setError(null);
    if (!val) {
      setLocality("");
      if (pinSource === "preset") {
        setPin(null);
        setLatInput("");
        setLngInput("");
        setPinSource("none");
      }
      return;
    }
    const matched = findPlaceByName(val);
    if (!matched) {
      setLocality("");
      if (pinSource === "preset") {
        setPin(null);
        setLatInput("");
        setLngInput("");
        setPinSource("none");
      }
      return;
    }
    const nextPin = { lat: matched.lat, lng: matched.lng };
    setLocality(matched.name);
    setCity(defaultCityForPlace(matched.name));
    setPin(nextPin);
    setMapCenter(nextPin);
    setLatInput(String(matched.lat));
    setLngInput(String(matched.lng));
    setPinSource("preset");
  }

  function handleCityInputChange(val: string) {
    setCity(val);
    setError(null);
    const exact = findExactPlace(val);
    if (exact) {
      // Only auto-sync on an exact match so typing doesn't jump to partial cities
      const nextPin = { lat: exact.lat, lng: exact.lng };
      setLocality(exact.name);
      setPin(nextPin);
      setMapCenter(nextPin);
      setLatInput(String(exact.lat));
      setLngInput(String(exact.lng));
      setPinSource("preset");
    } else if (pinSource === "preset") {
      // Clear stale preset locality/coordinates when city changes to an unknown/different place
      setLocality("");
      setPin(null);
      setLatInput("");
      setLngInput("");
      setPinSource("none");
    }
  }

  function handleManualMapPin(nextPin: GeoPoint) {
    setError(null);
    setPin(nextPin);
    setMapCenter(nextPin);
    setLatInput(String(nextPin.lat));
    setLngInput(String(nextPin.lng));
    setPinSource("manual");
  }

  function handleManualCoordChange(kind: "lat" | "lng", val: string) {
    setError(null);
    const nextLatStr = kind === "lat" ? val : latInput;
    const nextLngStr = kind === "lng" ? val : lngInput;
    if (kind === "lat") setLatInput(val);
    else setLngInput(val);

    if (nextLatStr.trim() === "" || nextLngStr.trim() === "") {
      setPin(null);
      setPinSource("none");
      return;
    }
    const lat = Number(nextLatStr);
    const lng = Number(nextLngStr);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180
    ) {
      const nextPin = { lat, lng };
      setPin(nextPin);
      setMapCenter(nextPin);
      setPinSource("manual");
    } else {
      setPin(null);
      setPinSource("manual");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedCity = city.trim();
    if (trimmedCity.length < 2) {
      setError("Enter your city or district in Karnataka.");
      return;
    }

    const isInst = role === "hospital" || role === "blood_bank";
    let resolvedPin: GeoPoint | null = null;

    if (role === "donor" || isInst) {
      if (pin) {
        resolvedPin = pin;
      } else if (latInput.trim() !== "" && lngInput.trim() !== "") {
        const lat = Number(latInput);
        const lng = Number(lngInput);
        if (
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          Math.abs(lat) <= 90 &&
          Math.abs(lng) <= 180
        ) {
          resolvedPin = { lat, lng };
        }
      }
      if (!resolvedPin) {
        setError(
          isInst
            ? "Select your Karnataka city/district or click the map to place the institution pin before submitting."
            : "Choose a listed Karnataka city/locality or enter valid latitude and longitude coordinates for your location."
        );
        return;
      }
    }

    setSubmitting(true);

    try {
      const payload = {
        role,
        displayName,
        email,
        password,
        phone,
        city: trimmedCity,
        locality: locality.trim() || trimmedCity,
        consentAccepted,
        ...(role === "donor" && resolvedPin
          ? {
              bloodGroup,
              age: age ? Number(age) : undefined,
              locationConsent,
              preferredContact,
              lat: resolvedPin.lat,
              lng: resolvedPin.lng,
            }
          : {}),
        ...(isInst && resolvedPin
          ? {
              legalName,
              registrationNumber,
              address,
              hours,
              lat: resolvedPin.lat,
              lng: resolvedPin.lng,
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

      {/* Patient / caregiver city field (required by server schema) */}
      {role === "patient" && (
        <div>
          <label htmlFor="pat-city" className="mb-1.5 block text-[14px] font-semibold">
            City or district
          </label>
          <input
            id="pat-city"
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="bc-input"
            placeholder="e.g. Mandya, Mysuru, Bengaluru"
          />
        </div>
      )}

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

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-loc" className="mb-1.5 block text-[14px] font-semibold">
                City or locality in Karnataka (kept private on the server)
              </label>
              <select
                id="reg-loc"
                value={locality}
                onChange={(e) => handlePresetSelect(e.target.value)}
                className="bc-input"
              >
                <option value="">Select a city or locality (or enter coordinates below)</option>
                <optgroup label="Mandya district">
                  {MANDYA_LOCALITIES.map((l) => (
                    <option key={l.name} value={l.name}>
                      {l.name} ({l.labelKn})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="All 31 Karnataka districts">
                  {KARNATAKA_DISTRICTS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.hq !== d.name ? `${d.name} (${d.hq})` : d.name} · {d.labelKn}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div>
              <label htmlFor="reg-city" className="mb-1.5 block text-[14px] font-semibold">
                District / city name
              </label>
              <input
                id="reg-city"
                required
                value={city}
                onChange={(e) => handleCityInputChange(e.target.value)}
                className="bc-input"
                placeholder="e.g. Mandya, Mysuru, Bengaluru"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-lat" className="mb-1.5 block text-[13px] font-semibold text-[#19283E]">
                Latitude (filled automatically or enter manually)
              </label>
              <input
                id="reg-lat"
                type="number"
                step="any"
                min={-90}
                max={90}
                required
                value={latInput}
                onChange={(e) => handleManualCoordChange("lat", e.target.value)}
                className="bc-input"
                placeholder="e.g. 12.9716"
              />
            </div>
            <div>
              <label htmlFor="reg-lng" className="mb-1.5 block text-[13px] font-semibold text-[#19283E]">
                Longitude (filled automatically or enter manually)
              </label>
              <input
                id="reg-lng"
                type="number"
                step="any"
                min={-180}
                max={180}
                required
                value={lngInput}
                onChange={(e) => handleManualCoordChange("lng", e.target.value)}
                className="bc-input"
                placeholder="e.g. 77.5946"
              />
            </div>
          </div>
          {!pin && (
            <p className="text-[13px] text-[#734809]">
              Location not set yet. Choose a listed Karnataka city/locality or
              enter exact latitude and longitude coordinates.
            </p>
          )}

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
              <label htmlFor="inst-city-pick" className="mb-1.5 block text-[14px] font-semibold">
                Karnataka city / district (centers map)
              </label>
              <select
                id="inst-city-pick"
                value={locality}
                onChange={(e) => handlePresetSelect(e.target.value)}
                className="bc-input"
              >
                <option value="">Select a city or click the map below</option>
                <optgroup label="Mandya district">
                  {MANDYA_LOCALITIES.map((l) => (
                    <option key={l.name} value={l.name}>
                      {l.name} ({l.labelKn})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="All 31 Karnataka districts">
                  {KARNATAKA_DISTRICTS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.hq !== d.name ? `${d.name} (${d.hq})` : d.name} · {d.labelKn}
                    </option>
                  ))}
                </optgroup>
              </select>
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
            <label htmlFor="inst-city-name" className="mb-1.5 block text-[14px] font-semibold">
              District / city name
            </label>
            <input
              id="inst-city-name"
              required
              value={city}
              onChange={(e) => handleCityInputChange(e.target.value)}
              className="bc-input"
              placeholder="e.g. Mandya, Mysuru, Bengaluru"
            />
          </div>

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
              placeholder="Street, locality, city, Karnataka PIN"
            />
          </div>

          <div>
            <p className="mb-1.5 text-[14px] font-semibold text-[#19283E]">
              Confirm map pin (required)
            </p>
            <MandyaMap
              pickerMode
              center={mapCenter}
              zoom={pin ? 12 : 7}
              selectedPin={pin ?? undefined}
              onSelectPin={handleManualMapPin}
              heightClass="h-[240px]"
            />
            {!pin && (
              <p className="mt-1.5 text-[13px] font-medium text-[#734809]">
                No pin selected yet. Choose a Karnataka city above or click the
                exact facility location on the map.
              </p>
            )}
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
