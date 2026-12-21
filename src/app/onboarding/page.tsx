"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BloodConnectLogo } from "@/components/Logo";
import { MandyaMap } from "@/components/MandyaMap";
import {
  BLOOD_GROUPS,
  KARNATAKA_DISTRICTS,
  KARNATAKA_VIEWPORT,
  MANDYA_LOCALITIES,
  defaultCityForPlace,
  findExactPlaceByName,
  findPlaceByName,
  formatBloodGroup,
} from "@/lib/domain/blood";
import type { GeoPoint } from "@/lib/types";

type OnboardingRole = "donor" | "patient" | "hospital" | "blood_bank";

export default function OnboardingPage() {
  const router = useRouter();
  const [role, setRole] = useState<OnboardingRole>("patient");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [locality, setLocality] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [locationConsent, setLocationConsent] = useState(true);

  const [legalName, setLegalName] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [address, setAddress] = useState("");

  const [pin, setPin] = useState<GeoPoint | null>(null);
  const [pinSource, setPinSource] = useState<"none" | "preset" | "manual">("none");
  const [mapCenter, setMapCenter] = useState<GeoPoint>(KARNATAKA_VIEWPORT);
  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isInstitution = role === "hospital" || role === "blood_bank";
  const needsCoordinates = role === "donor" || isInstitution;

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
    const exact = findExactPlaceByName(val);
    if (exact) {
      const nextPin = { lat: exact.lat, lng: exact.lng };
      setLocality(exact.name);
      setPin(nextPin);
      setMapCenter(nextPin);
      setLatInput(String(exact.lat));
      setLngInput(String(exact.lng));
      setPinSource("preset");
    } else if (pinSource === "preset") {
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
    if (loading) return;
    setError(null);

    const trimmedCity = city.trim();
    if (trimmedCity.length < 2) {
      setError("Enter your city or district in Karnataka.");
      return;
    }

    if (role === "donor" && !bloodGroup) {
      setError("Select your blood group to continue as a donor.");
      return;
    }

    if (
      isInstitution &&
      (legalName.trim().length < 2 ||
        registrationNumber.trim().length < 3 ||
        address.trim().length < 5)
    ) {
      setError(
        "Enter the institution legal name, registration number, and full address."
      );
      return;
    }

    let resolvedPin: GeoPoint | null = null;
    if (needsCoordinates) {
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
          isInstitution
            ? "Choose your Karnataka city/district, enter coordinates, or click the map to place the institution pin before continuing."
            : "Choose a listed Karnataka city/locality, enter valid latitude and longitude, or click the map to confirm your location."
        );
        return;
      }
    }

    setLoading(true);
    try {
      const payload = {
        role,
        displayName,
        phone,
        city: trimmedCity,
        locality: locality.trim() || trimmedCity,
        consentAccepted,
        ...(role === "donor" && resolvedPin
          ? {
              bloodGroup,
              locationConsent,
              lat: resolvedPin.lat,
              lng: resolvedPin.lng,
            }
          : {}),
        ...(isInstitution && resolvedPin
          ? {
              legalName: legalName.trim(),
              registrationNumber: registrationNumber.trim(),
              address: address.trim(),
              lat: resolvedPin.lat,
              lng: resolvedPin.lng,
            }
          : {}),
      };

      const res = await fetch("/api/auth/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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
        className="bc-card-elevated w-full max-w-[580px] space-y-4 bg-white p-7"
      >
        <h1 className="text-[24px] font-extrabold text-[#19283E]">
          Complete your onboarding
        </h1>
        <p className="text-[14px] text-[#526074]">
          Choose your role, enter your Karnataka location, and confirm consent
          before entering your dashboard.
        </p>

        <div>
          <label htmlFor="ob-role" className="mb-1.5 block text-[14px] font-semibold">
            Role
          </label>
          <select
            id="ob-role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as OnboardingRole);
              setError(null);
            }}
            className="bc-input"
          >
            <option value="patient">Patient or caregiver</option>
            <option value="donor">Donor</option>
            <option value="hospital">Hospital</option>
            <option value="blood_bank">Blood bank</option>
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ob-name" className="mb-1.5 block text-[14px] font-semibold">
              {isInstitution ? "Representative name" : "Full name"}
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
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="bc-input"
              placeholder="+91 90000 00000"
            />
          </div>
        </div>

        {role === "donor" && (
          <div>
            <label htmlFor="ob-bg" className="mb-1.5 block text-[14px] font-semibold">
              Blood group
            </label>
            <select
              id="ob-bg"
              required
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value)}
              className="bc-input"
            >
              <option value="">Select blood group</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {formatBloodGroup(bg)}
                </option>
              ))}
            </select>
          </div>
        )}

        {isInstitution && (
          <div className="space-y-4 rounded-2xl border border-[#E5E0D8] bg-[#FCFBF9] p-4">
            <p className="text-[14px] font-semibold text-[#19283E]">
              Institution details (starts pending admin verification)
            </p>
            <div>
              <label htmlFor="ob-legal" className="mb-1.5 block text-[14px] font-semibold">
                Legal name
              </label>
              <input
                id="ob-legal"
                required
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                className="bc-input"
                placeholder="Official hospital or blood centre name"
              />
            </div>
            <div>
              <label htmlFor="ob-regno" className="mb-1.5 block text-[14px] font-semibold">
                Registration / licence number
              </label>
              <input
                id="ob-regno"
                required
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                className="bc-input"
              />
            </div>
            <div>
              <label htmlFor="ob-address" className="mb-1.5 block text-[14px] font-semibold">
                Full street address
              </label>
              <input
                id="ob-address"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="bc-input"
              />
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ob-preset" className="mb-1.5 block text-[14px] font-semibold">
              Karnataka city / locality preset
            </label>
            <select
              id="ob-preset"
              value={
                [...MANDYA_LOCALITIES, ...KARNATAKA_DISTRICTS].some(
                  (p) => p.name === locality
                )
                  ? locality
                  : ""
              }
              onChange={(e) => handlePresetSelect(e.target.value)}
              className="bc-input"
            >
              <option value="">Choose a Karnataka district or locality</option>
              <optgroup label="All 31 Karnataka districts">
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.hq !== d.name ? `${d.name} (${d.hq})` : d.name} · {d.labelKn}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Mandya district">
                {MANDYA_LOCALITIES.map((l) => (
                  <option key={l.name} value={l.name}>
                    {l.name} ({l.labelKn})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label htmlFor="ob-city" className="mb-1.5 block text-[14px] font-semibold">
              City or district
            </label>
            <input
              id="ob-city"
              required
              value={city}
              onChange={(e) => handleCityInputChange(e.target.value)}
              className="bc-input"
              placeholder="e.g. Bengaluru, Mysuru, Mandya"
            />
          </div>
        </div>

        {needsCoordinates && (
          <div className="space-y-3 rounded-2xl border border-[#E5E0D8] bg-[#FCFBF9] p-4">
            <p className="text-[14px] font-semibold text-[#19283E]">
              {isInstitution
                ? "Confirm institution coordinates / map pin (required)"
                : "Confirm approximate donor location (required)"}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ob-lat" className="mb-1 block text-[13px] font-semibold">
                  Latitude
                </label>
                <input
                  id="ob-lat"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  required
                  value={latInput}
                  onChange={(e) => handleManualCoordChange("lat", e.target.value)}
                  className="bc-input"
                  placeholder="e.g. 12.9716"
                />
              </div>
              <div>
                <label htmlFor="ob-lng" className="mb-1 block text-[13px] font-semibold">
                  Longitude
                </label>
                <input
                  id="ob-lng"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  required
                  value={lngInput}
                  onChange={(e) => handleManualCoordChange("lng", e.target.value)}
                  className="bc-input"
                  placeholder="e.g. 77.5946"
                />
              </div>
            </div>
            <MandyaMap
              pickerMode
              center={mapCenter}
              zoom={pin ? 12 : 7}
              selectedPin={pin ?? undefined}
              onSelectPin={handleManualMapPin}
              heightClass="h-[220px]"
              ariaLabel="Interactive OpenStreetMap to place your Karnataka location pin"
            />
            {!pin && (
              <p className="text-[12px] font-medium text-[#734809]">
                No pin confirmed yet. Select a Karnataka city above, enter
                coordinates, or click the map.
              </p>
            )}
            {role === "donor" && (
              <label className="flex items-start gap-2 text-[13px] text-[#526074]">
                <input
                  type="checkbox"
                  checked={locationConsent}
                  onChange={(e) => setLocationConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#BE2142]"
                />
                <span>
                  Allow BloodConnect to use my approximate coordinates for
                  radius matching (exact location is never shown publicly).
                </span>
              </label>
            )}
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
