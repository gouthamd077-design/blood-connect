"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Crosshair,
  Hospital,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  FIND_BLOOD_RADIUS_OPTIONS,
  KARNATAKA_DISTRICTS,
  MANDYA_CENTER,
  formatBloodGroup,
  haversineKm,
} from "@/lib/domain/blood";
import {
  DEMO_MANDYA_CENTER,
  buildFindBloodDemoDataset,
  type DemoCentreResult,
} from "@/lib/demo/find-blood-demo";
import { formatRelativeTime } from "@/lib/format";
import type {
  BloodComponent,
  BloodGroup,
  GeoPoint,
  PublicDonorResult,
  PublicStockResult,
} from "@/lib/types";

type LocationMode = "current" | "hospital" | "manual";
type ResultTab = "all" | "donors" | "blood_banks" | "hospitals";

const NEXT_RADIUS: Record<number, number> = {
  2: 5,
  5: 10,
  10: 15,
  15: 25,
  25: 50,
  50: 100,
};

function availabilityBadge(state: PublicDonorResult["availabilityState"]) {
  if (state === "available_now") {
    return { label: "Available Now", cls: "bg-[#DCFCE7] text-[#166534] border-[#86EFAC]" };
  }
  if (state === "confirmation_required") {
    return { label: "Confirmation Required", cls: "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]" };
  }
  return { label: "Currently Unavailable", cls: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]" };
}

export function FindBloodNearbyPanel({
  initialOrigin = MANDYA_CENTER,
  initialGroup = "",
  initialRadiusKm = 25,
  initialDonors = [],
  initialCentres = [],
  isAuthenticated = false,
}: {
  initialOrigin?: GeoPoint;
  initialGroup?: string;
  initialRadiusKm?: number;
  initialDonors?: PublicDonorResult[];
  initialCentres?: PublicStockResult[];
  isAuthenticated?: boolean;
}) {
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerGroupRef = useRef<import("leaflet").LayerGroup | null>(null);
  const circleRef = useRef<import("leaflet").Circle | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // Mode toggle: production Supabase data by default; Demo Mode strictly separated!
  const [demoMode, setDemoMode] = useState(false);
  const [demoCenter, setDemoCenter] = useState<GeoPoint>(DEMO_MANDYA_CENTER);
  const [demoCenterLabel, setDemoCenterLabel] = useState(
    "Mandya, Karnataka (Demo Centre)"
  );

  // Search form fields
  const [locationMode, setLocationMode] = useState<LocationMode>("manual");
  const [origin, setOrigin] = useState<GeoPoint>(initialOrigin);
  const [detectedLabel, setDetectedLabel] = useState<string>(
    `${initialOrigin.lat.toFixed(4)}, ${initialOrigin.lng.toFixed(4)}`
  );
  const [stateName, setStateName] = useState("Karnataka");
  const [districtName, setDistrictName] = useState("Mandya");
  const [localityName, setLocalityName] = useState("");
  const [hospitalName, setHospitalName] = useState("");
  const [bloodGroup, setBloodGroup] = useState<string>(initialGroup);
  const [bloodComponent, setBloodComponent] = useState<BloodComponent>("prbc");
  const [radiusKm, setRadiusKm] = useState<number>(
    (FIND_BLOOD_RADIUS_OPTIONS as readonly number[]).includes(initialRadiusKm)
      ? initialRadiusKm
      : 25
  );
  const [tab, setTab] = useState<ResultTab>("all");

  // Production live fetched state
  const [prodDonors, setProdDonors] = useState<PublicDonorResult[]>(initialDonors);
  const [prodCentres, setProdCentres] = useState<PublicStockResult[]>(initialCentres);
  const [loading, setLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Active selected donor / dialog for simulated Demo actions
  const [selectedDonor, setSelectedDonor] = useState<PublicDonorResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [requestedIds, setRequestedIds] = useState<Record<string, boolean>>({});
  const [callDialogDonor, setCallDialogDonor] = useState<PublicDonorResult | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  // Build isolated Demo dataset whenever Demo Mode is enabled
  const demoDataset = useMemo(
    () => buildFindBloodDemoDataset(demoCenter, demoCenterLabel),
    [demoCenter, demoCenterLabel]
  );

  const activeOrigin = demoMode ? demoDataset.center : origin;

  // Fetch live production donors & centres (cross-district radius!) whenever filters change
  const fetchProduction = useCallback(
    async (opts: {
      nextOrigin: GeoPoint;
      nextRadius: number;
      nextGroup: string;
      nextComponent: BloodComponent;
    }) => {
      setLoading(true);
      setFetchError(null);
      try {
        const qs = new URLSearchParams();
        qs.set("lat", String(opts.nextOrigin.lat));
        qs.set("lng", String(opts.nextOrigin.lng));
        qs.set("maxKm", String(opts.nextRadius));
        qs.set("crossDistrict", "true");
        qs.set("sort", "distance");
        if (opts.nextGroup && opts.nextGroup !== "UNKNOWN") {
          qs.set("group", opts.nextGroup);
        }
        if (opts.nextComponent) qs.set("component", opts.nextComponent);
        const res = await fetch(`/api/stock/public?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          error?: string;
          donors?: PublicDonorResult[];
          results?: PublicStockResult[];
        };
        if (!res.ok) throw new Error(data.error ?? "Could not fetch nearby results.");
        setProdDonors(data.donors ?? []);
        setProdCentres(data.results ?? []);
      } catch (err) {
        setFetchError(err instanceof Error ? err.message : "Network error loading nearby results.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Trigger real API refresh whenever origin, radius, blood group, or component changes in production mode
  useEffect(() => {
    if (demoMode) return;
    const t = window.setTimeout(() => {
      void fetchProduction({
        nextOrigin: origin,
        nextRadius: radiusKm,
        nextGroup: bloodGroup,
        nextComponent: bloodComponent,
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, [demoMode, origin, radiusKm, bloodGroup, bloodComponent, fetchProduction]);

  // Compute filtered & distance-sorted results for the active mode
  const filteredDonors: PublicDonorResult[] = useMemo(() => {
    if (demoMode) {
      return demoDataset.donors
        .filter((d) => {
          if (bloodGroup && bloodGroup !== "UNKNOWN" && d.bloodGroup !== bloodGroup) {
            return false;
          }
          return haversineKm(demoDataset.center, d.approxLocation) <= radiusKm;
        })
        .map((d) => ({
          ...d,
          distanceKm: Number(haversineKm(demoDataset.center, d.approxLocation).toFixed(1)),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm);
    }
    return [...prodDonors]
      .filter((d) => d.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [demoMode, demoDataset, bloodGroup, radiusKm, prodDonors]);

  const demoBanksInRadius: DemoCentreResult[] = useMemo(
    () =>
      demoDataset.bloodBanks
        .filter((b) => haversineKm(demoDataset.center, b.location) <= radiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm),
    [demoDataset, radiusKm]
  );

  const demoHospitalsInRadius: DemoCentreResult[] = useMemo(
    () =>
      demoDataset.hospitals
        .filter((h) => haversineKm(demoDataset.center, h.location) <= radiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm),
    [demoDataset, radiusKm]
  );

  // Deduplicate real centres into blood banks and hospitals
  const prodCentresDedup = useMemo(() => {
    const map = new Map<string, PublicStockResult>();
    for (const r of prodCentres) {
      if (r.distanceKm > radiusKm) continue;
      if (!map.has(r.institutionId)) map.set(r.institutionId, r);
    }
    return Array.from(map.values()).sort((a, b) => a.distanceKm - b.distanceKm);
  }, [prodCentres, radiusKm]);

  const bloodBanksList = demoMode
    ? demoBanksInRadius
    : prodCentresDedup
        .filter((c) => c.type === "blood_bank")
        .map((c) => ({
          id: c.institutionId,
          name: c.institutionName,
          type: "blood_bank" as const,
          locality: c.locality,
          address: c.address,
          distanceKm: c.distanceKm,
          location: c.location,
          phone: c.contactPhone,
          lastUpdatedAt: c.lastUpdatedAt,
          componentStocks: c.componentStocks ?? null,
          availableUnits: c.availableUnits,
          isDemoData: c.dataSource === "demo",
        }));

  const hospitalsList = demoMode
    ? demoHospitalsInRadius
    : prodCentresDedup
        .filter((c) => c.type === "hospital")
        .map((c) => ({
          id: c.institutionId,
          name: c.institutionName,
          type: "hospital" as const,
          locality: c.locality,
          address: c.address,
          distanceKm: c.distanceKm,
          location: c.location,
          phone: c.contactPhone,
          lastUpdatedAt: c.lastUpdatedAt,
          componentStocks: c.componentStocks ?? null,
          availableUnits: c.availableUnits,
          isDemoData: c.dataSource === "demo",
        }));

  const availableNowCount = filteredDonors.filter(
    (d) => d.availabilityState === "available_now"
  ).length;

  // Browser Geolocation + OpenStreetMap Nominatim Reverse Geocoding (never fakes GPS on failure!)
  function handleUseCurrentLocation() {
    setGpsError(null);
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setGpsError("Geolocation is not supported by this browser. Use manual selection or click the map.");
      return;
    }
    if (!window.isSecureContext && window.location.hostname !== "localhost") {
      setGpsError("Location access requires a secure HTTPS connection. Please use manual selection.");
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextPt: GeoPoint = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        if (pos.coords.accuracy > 5000) {
          setGpsError(
            `Detected location accuracy is low (~${Math.round(pos.coords.accuracy / 1000)} km). You can refine it by clicking the map.`
          );
        }
        setLocationMode("current");
        setOrigin(nextPt);
        let label = `${nextPt.lat.toFixed(4)}, ${nextPt.lng.toFixed(4)}`;
        try {
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${nextPt.lat}&lon=${nextPt.lng}&zoom=14`,
            { headers: { Accept: "application/json" } }
          );
          if (geoRes.ok) {
            const g = (await geoRes.json()) as {
              display_name?: string;
              address?: {
                state?: string;
                state_district?: string;
                county?: string;
                city?: string;
                town?: string;
                suburb?: string;
                village?: string;
              };
            };
            const a = g.address;
            if (a?.state) setStateName(a.state);
            const dist = a?.state_district || a?.county || a?.city || "";
            if (dist) setDistrictName(dist.replace(/ district$/i, ""));
            const loc = a?.suburb || a?.town || a?.village || a?.city || "";
            if (loc) setLocalityName(loc);
            label = [loc, dist, a?.state].filter(Boolean).join(", ") || g.display_name || label;
          }
        } catch {
          // Reverse geocoding optional; detected GPS coordinates still remain valid!
        }
        setDetectedLabel(label);
        if (demoMode) {
          setDemoCenter(nextPt);
          setDemoCenterLabel(`${label} (Demo around GPS)`);
          showToast(`Demo records generated around your detected location (${label}).`);
        } else {
          showToast(`Location detected: ${label}`);
        }
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            "Location permission was denied. Enable browser location permission or choose a district/location manually."
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError(
            "GPS position is currently unavailable on this device. Please select a location manually."
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsError(
            "Location request timed out. Retry outdoors or select a location manually."
          );
        } else {
          setGpsError("Could not determine your location. Please select a location manually.");
        }
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 }
    );
  }

  // Initialize Leaflet map once
  useEffect(() => {
    let active = true;
    void import("leaflet").then((L) => {
      if (!active || !mapDivRef.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(mapDivRef.current, {
        center: [activeOrigin.lat, activeOrigin.lng],
        zoom: 11,
        scrollWheelZoom: false,
      });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      circleRef.current = L.circle([activeOrigin.lat, activeOrigin.lng], {
        radius: radiusKm * 1000,
        color: "#2563EB",
        weight: 2,
        dashArray: "7 6",
        fillColor: "#2563EB",
        fillOpacity: 0.08,
      }).addTo(map);

      layerGroupRef.current = L.layerGroup().addTo(map);
      map.on("click", (e) => {
        const clicked: GeoPoint = {
          lat: Number(e.latlng.lat.toFixed(5)),
          lng: Number(e.latlng.lng.toFixed(5)),
        };
        setLocationMode("manual");
        setOrigin(clicked);
        setDetectedLabel(`Pinned: ${clicked.lat.toFixed(4)}, ${clicked.lng.toFixed(4)}`);
      });
      mapRef.current = map;
      setMapReady(true);
    });
    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
        circleRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update radius circle & zoom smoothly on radius/origin changes
  useEffect(() => {
    const map = mapRef.current;
    const circle = circleRef.current;
    if (!map || !circle || !mapReady) return;
    circle.setLatLng([activeOrigin.lat, activeOrigin.lng]);
    circle.setRadius(radiusKm * 1000);
    map.fitBounds(circle.getBounds(), { padding: [30, 30], animate: true, maxZoom: 14 });
  }, [activeOrigin.lat, activeOrigin.lng, radiusKm, mapReady]);

  // Draw BLUE (origin), RED (Individual Donors), GREEN (Blood Banks), PURPLE (Hospitals)
  useEffect(() => {
    const L = leafletRef.current;
    const group = layerGroupRef.current;
    if (!L || !group || !mapReady) return;
    group.clearLayers();

    // BLUE — Selected Search Location
    const originIcon = L.divIcon({
      className: "",
      html: `<div title="Search Location" style="transform:translate(-50%,-50%);width:18px;height:18px;border-radius:999px;background:#2563EB;border:3px solid #fff;box-shadow:0 0 0 5px rgba(37,99,235,0.28);"></div>`,
      iconSize: [0, 0],
    });
    L.marker([activeOrigin.lat, activeOrigin.lng], {
      icon: originIcon,
      zIndexOffset: 1000,
    })
      .addTo(group)
      .bindPopup(
        `<strong>Selected Search Location</strong><br/>${
          demoMode ? demoCenterLabel : detectedLabel
        }`
      );

    // RED — Individual Blood Donors
    if (tab === "all" || tab === "donors") {
      for (const d of filteredDonors) {
        const icon = L.divIcon({
          className: "",
          html: `<div title="${d.displayName} (${d.bloodGroup})" style="transform:translate(-50%,-50%);width:34px;height:34px;border-radius:999px;background:#DC2626;color:#fff;border:3px solid #fff;box-shadow:0 3px 10px rgba(220,38,38,0.45);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:11px;cursor:pointer;">${d.bloodGroup.replace("-", "−")}</div>`,
          iconSize: [0, 0],
        });
        const m = L.marker([d.approxLocation.lat, d.approxLocation.lng], {
          icon,
          zIndexOffset: 800,
        }).addTo(group);
        m.on("click", () => setSelectedDonor(d));
      }
    }

    // GREEN — Blood Banks
    if (tab === "all" || tab === "blood_banks") {
      const items = demoMode ? demoBanksInRadius : bloodBanksList;
      for (const b of items) {
        const icon = L.divIcon({
          className: "",
          html: `<div title="${b.name}" style="transform:translate(-50%,-50%);width:30px;height:30px;border-radius:8px;background:#16A34A;color:#fff;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(22,163,74,0.42);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;">B</div>`,
          iconSize: [0, 0],
        });
        L.marker([b.location.lat, b.location.lng], { icon, zIndexOffset: 650 })
          .addTo(group)
          .bindPopup(`<strong>${b.name}</strong><br/>${b.distanceKm} km · Blood Bank`);
      }
    }

    // PURPLE — Hospitals
    if (tab === "all" || tab === "hospitals") {
      const items = demoMode ? demoHospitalsInRadius : hospitalsList;
      for (const h of items) {
        const icon = L.divIcon({
          className: "",
          html: `<div title="${h.name}" style="transform:translate(-50%,-50%);width:30px;height:30px;border-radius:8px;background:#7C3AED;color:#fff;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(124,58,237,0.42);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;">H</div>`,
          iconSize: [0, 0],
        });
        L.marker([h.location.lat, h.location.lng], { icon, zIndexOffset: 700 })
          .addTo(group)
          .bindPopup(`<strong>${h.name}</strong><br/>${h.distanceKm} km · Hospital`);
      }
    }
  }, [
    mapReady,
    activeOrigin,
    demoMode,
    demoCenterLabel,
    detectedLabel,
    tab,
    filteredDonors,
    demoBanksInRadius,
    demoHospitalsInRadius,
    bloodBanksList,
    hospitalsList,
  ]);

  const activeCompMeta = BLOOD_COMPONENTS.find((c) => c.id === bloodComponent);
  const selectedGroupKey = (
    bloodGroup && bloodGroup !== "UNKNOWN" ? bloodGroup : "B+"
  ) as BloodGroup;

  return (
    <section className="space-y-5">
      {/* Mode Header: Real Production Data vs Toggleable College Presentation Demo Mode */}
      <div className="bc-card-elevated bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${
                demoMode
                  ? "bg-[#EA580C] text-white"
                  : "bg-[#FEF2F2] text-[#DC2626]"
              }`}
            >
              {demoMode
                ? "DEMO MODE · Fictional Data (Separate from Production)"
                : "Live Location & Nearby Individual Donors"}
            </span>
            <h2 className="mt-1.5 text-[22px] font-extrabold text-[#0F172A]">
              Find Nearby Individual Donors, Blood Banks &amp; Hospitals
            </h2>
            <p className="text-[13px] text-[#64748B]">
              Uses real Haversine distance across the selected radius (never
              blocked by district boundaries). Real donor contacts stay private
              until hospital verification and donor acceptance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !demoMode;
                setDemoMode(next);
                setSelectedDonor(null);
                if (next) {
                  setDemoCenter(DEMO_MANDYA_CENTER);
                  setDemoCenterLabel("Mandya, Karnataka (Demo Centre)");
                  if (!bloodGroup) setBloodGroup("B+");
                  showToast("Demo Mode enabled — 21 fictional donors (5 exact B+ test donors), 5 banks, 5 hospitals around Mandya.");
                } else {
                  showToast("Switched back to live production Supabase records.");
                }
              }}
              className={`rounded-xl px-3.5 py-2 text-[12px] font-extrabold border-2 transition-colors ${
                demoMode
                  ? "border-[#EA580C] bg-[#FFF7ED] text-[#C2410C]"
                  : "border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#EA580C]"
              }`}
            >
              {demoMode ? "Exit Demo Mode" : "Enable Demo Mode (Mandya)"}
            </button>
            {demoMode && (
              <button
                type="button"
                onClick={() => {
                  setDemoCenter(origin);
                  setDemoCenterLabel(`${detectedLabel} (Demo around GPS)`);
                  showToast("Generated fictional demo donors around your selected/current location.");
                }}
                className="bc-btn-neutral !min-h-[38px] !px-3 !text-[12px]"
              >
                Demo around my location
              </button>
            )}
          </div>
        </div>

        {/* Location Controls + Blood Group + Mandatory Blood Component */}
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="nb-district" className="mb-1 block text-[12px] font-bold text-[#334155]">
              District (Karnataka)
            </label>
            <select
              id="nb-district"
              value={districtName}
              onChange={(e) => {
                const val = e.target.value;
                setDistrictName(val);
                const match = KARNATAKA_DISTRICTS.find((d) => d.name === val);
                if (match) {
                  setLocationMode("manual");
                  setOrigin({ lat: match.lat, lng: match.lng });
                  setDetectedLabel(`${match.name}, Karnataka`);
                  if (demoMode) {
                    setDemoCenter({ lat: match.lat, lng: match.lng });
                    setDemoCenterLabel(`${match.name} (Demo Centre)`);
                  }
                }
              }}
              className="bc-input !min-h-[42px] text-[14px]"
            >
              {KARNATAKA_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="nb-bg" className="mb-1 block text-[12px] font-bold text-[#334155]">
              Blood Group
            </label>
            <select
              id="nb-bg"
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value)}
              className="bc-input !min-h-[42px] text-[14px]"
            >
              <option value="">All blood groups</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {formatBloodGroup(bg)}
                </option>
              ))}
              <option value="UNKNOWN">Unknown / Confirm with Hospital</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="nb-comp" className="mb-1 block text-[12px] font-bold text-[#334155]">
              Blood Component Required <span className="text-[#DC2626]">*</span>
            </label>
            <select
              id="nb-comp"
              required
              value={bloodComponent}
              onChange={(e) => setBloodComponent(e.target.value as BloodComponent)}
              className="bc-input !min-h-[42px] text-[14px]"
            >
              {BLOOD_COMPONENTS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            {activeCompMeta && (
              <p className="mt-1 text-[11px] text-[#64748B]">
                <strong>i:</strong> {activeCompMeta.description} Select the
                component specified by your hospital or doctor.
              </p>
            )}
          </div>
        </div>

        {/* Location Source Buttons + Use My Current Location */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleUseCurrentLocation}
            className="bc-btn-primary !bg-[#2563EB] !border-[#2563EB] !min-h-[40px] !px-4 !text-[13px]"
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
            {gpsLoading ? "Detecting GPS…" : "Use My Current Location"}
          </button>

          <button
            type="button"
            onClick={() => {
              setLocationMode("hospital");
              if (hospitalName.trim()) {
                showToast(`Using selected hospital: ${hospitalName}`);
              }
            }}
            className={`rounded-xl px-3 py-2 text-[12px] font-bold border ${
              locationMode === "hospital"
                ? "border-[#7C3AED] bg-[#F5F3FF] text-[#6D28D9]"
                : "border-[#CBD5E1] bg-white text-[#475569]"
            }`}
          >
            Selected Hospital Location
          </button>
          <input
            type="text"
            value={hospitalName}
            onChange={(e) => setHospitalName(e.target.value)}
            placeholder="Hospital name (optional)"
            className="bc-input !min-h-[38px] !w-52 !text-[13px]"
          />
          <span className="text-[12px] text-[#475569]">
            <MapPin className="inline h-3.5 w-3.5 text-[#2563EB]" />{" "}
            {demoMode ? demoCenterLabel : detectedLabel}
            {localityName && !demoMode ? ` (${localityName}, ${districtName}, ${stateName})` : ""}
          </span>
        </div>

        {gpsError && (
          <p role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-[13px] text-[#991B1B]">
            <AlertCircle className="mr-1.5 inline h-4 w-4" />
            {gpsError}
          </p>
        )}
        {fetchError && !demoMode && (
          <p role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-[13px] text-[#991B1B]">
            {fetchError}
          </p>
        )}

        {/* Working Radius Selector (2 / 5 / 10 / 15 / 25 / 50 / 100 km) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[12px] font-bold uppercase tracking-wide text-[#64748B]">
              Search Radius:
            </span>
            {FIND_BLOOD_RADIUS_OPTIONS.map((km) => (
              <button
                key={km}
                type="button"
                aria-pressed={radiusKm === km}
                onClick={() => setRadiusKm(km)}
                className={`rounded-xl px-3 py-1.5 text-[12px] font-extrabold transition-all ${
                  radiusKm === km
                    ? "bg-[#2563EB] text-white shadow-sm"
                    : "border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#2563EB]"
                }`}
              >
                {km} km
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 text-[12px] font-bold">
            <span className="rounded-lg bg-[#FEF2F2] px-2.5 py-1 text-[#B91C1C]">
              Available Donors: {availableNowCount}
            </span>
            <span className="rounded-lg bg-[#F0FDF4] px-2.5 py-1 text-[#15803D]">
              Blood Banks: {bloodBanksList.length}
            </span>
            <span className="rounded-lg bg-[#F5F3FF] px-2.5 py-1 text-[#6D28D9]">
              Hospitals: {hospitalsList.length}
            </span>
            <span className="rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-[#1D4ED8]">
              Search Radius: {radiusKm} km
            </span>
          </div>
        </div>
      </div>

      {toast && (
        <div role="status" className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] px-4 py-2.5 text-[13px] font-semibold text-[#166534]">
          <CheckCircle2 className="mr-1.5 inline h-4 w-4" />
          {toast}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "all", label: `All Results (${filteredDonors.length + bloodBanksList.length + hospitalsList.length})` },
            { id: "donors", label: `Available Donors (${filteredDonors.length})` },
            { id: "blood_banks", label: `Blood Banks (${bloodBanksList.length})` },
            { id: "hospitals", label: `Hospitals (${hospitalsList.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-2 text-[13px] font-bold transition-colors ${
              tab === t.id
                ? "bg-[#0F172A] text-white"
                : "border border-[#CBD5E1] bg-white text-[#475569] hover:border-[#0F172A]"
            }`}
          >
            {t.label}
          </button>
        ))}
        {loading && !demoMode && (
          <span className="self-center text-[12px] font-semibold text-[#64748B]">
            Refreshing live distances…
          </span>
        )}
      </div>

      {/* Unified Map (RED Donors, GREEN Blood Banks, PURPLE Hospitals, BLUE Search Location) */}
      <div className="overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-sm">
        <div
          ref={mapDivRef}
          className="h-[380px] w-full sm:h-[430px]"
          aria-label="Map showing nearby individual donors, blood banks, hospitals, and selected search location"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#E2E8F0] px-4 py-2.5 text-[11px] font-semibold text-[#334155]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#DC2626]" />
            Individual Blood Donors
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded bg-[#16A34A] text-[9px] font-black text-white">B</span>
            Blood Banks
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded bg-[#7C3AED] text-[9px] font-black text-white">H</span>
            Hospitals
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#2563EB]" />
            Selected Search Location
          </span>
        </div>
      </div>

      {/* Selected Donor Popup Card */}
      {selectedDonor && (
        <div className="rounded-2xl border-2 border-[#DC2626] bg-white p-5 shadow-md space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[18px] font-extrabold text-[#0F172A]">
                  {selectedDonor.displayName} ({formatBloodGroup(selectedDonor.bloodGroup)})
                </h3>
                {selectedDonor.isDemoData && (
                  <span className="rounded-full bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-bold text-[#C2410C]">
                    Demo Data
                  </span>
                )}
              </div>
              <p className="text-[13px] text-[#64748B]">
                {selectedDonor.locality} · {selectedDonor.distanceKm} km away ·{" "}
                {selectedDonor.donationPreference}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDonor(null)}
              aria-label="Close donor details"
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (demoMode) {
                  setRequestedIds((p) => ({ ...p, [selectedDonor.id]: true }));
                  showToast(`Simulated donation request sent to ${selectedDonor.displayName} (no real notification sent).`);
                } else {
                  showToast("In production, raise a hospital-verified request to notify consenting donors.");
                }
              }}
              className="bc-btn-primary !min-h-[38px] !px-4 !text-[12px]"
            >
              <Send className="h-3.5 w-3.5" />
              {requestedIds[selectedDonor.id]
                ? "Request Sent (Demo)"
                : "Send Donation Request"}
            </button>
            {demoMode ? (
              <button
                type="button"
                onClick={() => setCallDialogDonor(selectedDonor)}
                className="bc-btn-neutral !min-h-[38px] !px-4 !text-[12px]"
              >
                <Phone className="h-3.5 w-3.5" />
                Call Donor (Demo)
              </button>
            ) : (
              <Link
                href={isAuthenticated ? "/request-blood" : "/login?next=/request-blood"}
                className="bc-btn-neutral !min-h-[38px] !px-4 !text-[12px]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Call unlocks after hospital approval &amp; consent
              </Link>
            )}
          </div>
        </div>
      )}

      {/* 1. INDIVIDUAL DONORS LIST (Prominent even when blood banks have stock) */}
      {(tab === "all" || tab === "donors") && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[18px] font-extrabold text-[#0F172A]">
              <Users className="h-5 w-5 text-[#DC2626]" />
              Individual Blood Donors ({filteredDonors.length} within {radiusKm} km)
            </h3>
            {NEXT_RADIUS[radiusKm] && (
              <button
                type="button"
                onClick={() => setRadiusKm(NEXT_RADIUS[radiusKm]!)}
                className="rounded-xl border border-[#DC2626] bg-[#FEF2F2] px-3 py-1.5 text-[12px] font-bold text-[#B91C1C]"
              >
                Expand Radius to {NEXT_RADIUS[radiusKm]} km
              </button>
            )}
          </div>

          {filteredDonors.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center space-y-3">
              <p className="text-[15px] font-semibold text-[#0F172A]">
                No available donors found within this radius. Try expanding your
                search radius.
              </p>
              {NEXT_RADIUS[radiusKm] && (
                <button
                  type="button"
                  onClick={() => setRadiusKm(NEXT_RADIUS[radiusKm]!)}
                  className="bc-btn-primary !min-h-[40px] !text-[13px]"
                >
                  Expand Radius ({NEXT_RADIUS[radiusKm]} km)
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {filteredDonors.map((d) => {
                const badge = availabilityBadge(d.availabilityState);
                return (
                  <article
                    key={d.id}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2.5 shadow-xs hover:border-[#DC2626] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedDonor(d)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DC2626] text-[12px] font-black text-white">
                          {formatBloodGroup(d.bloodGroup)}
                        </span>
                        <div>
                          <p className="font-extrabold text-[#0F172A]">
                            {d.displayName}
                          </p>
                          <p className="text-[12px] text-[#64748B]">
                            {d.locality} · <strong>{d.distanceKm} km</strong>
                          </p>
                        </div>
                      </button>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>

                    <div className="text-[11px] text-[#475569] space-y-0.5">
                      <p>
                        <Clock className="mr-1 inline h-3 w-3" />
                        Confirmed: {formatRelativeTime(d.lastConfirmedAt)}
                      </p>
                      <p>Preference: {d.donationPreference}</p>
                      {d.lastDonationDate && <p>Last donation: {d.lastDonationDate}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {d.isDemoData && (
                        <span className="rounded-md bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-bold text-[#C2410C]">
                          Demo Data
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedDonor(d)}
                        className="ml-auto text-[12px] font-bold text-[#DC2626] hover:underline"
                      >
                        {demoMode ? "Contact / Request →" : "View & Request →"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2. BLOOD BANKS (with separate component stock per blood group) */}
      {(tab === "all" || tab === "blood_banks") && (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-[18px] font-extrabold text-[#0F172A]">
            <Building2 className="h-5 w-5 text-[#16A34A]" />
            Blood Banks ({bloodBanksList.length} within {radiusKm} km)
          </h3>
          {bloodBanksList.length === 0 ? (
            <p className="rounded-2xl border border-[#E2E8F0] bg-white p-4 text-[13px] text-[#64748B]">
              No blood banks within {radiusKm} km. Try expanding the radius.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {bloodBanksList.map((b) => {
                const compMap =
                  "componentStocksByGroup" in b
                    ? b.componentStocksByGroup[selectedGroupKey] ?? null
                    : b.componentStocks ?? null;
                return (
                  <article key={b.id} className="rounded-2xl border border-[#BBF7D0] bg-white p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-[#0F172A]">{b.name}</p>
                        <p className="text-[12px] text-[#64748B]">
                          {b.address} · <strong>{b.distanceKm} km</strong>
                        </p>
                      </div>
                      {b.isDemoData && (
                        <span className="rounded-full bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-bold text-[#C2410C]">
                          Demo Data
                        </span>
                      )}
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] p-3 text-[12px]">
                      <p className="mb-1.5 font-bold text-[#0F172A]">
                        Blood Group {formatBloodGroup(selectedGroupKey)} component stock:
                      </p>
                      {compMap ? (
                        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                          <span>PRBC: <strong>{compMap.prbc ?? "—"}</strong></span>
                          <span>FFP: <strong>{compMap.ffp ?? "—"}</strong></span>
                          <span>RDP: <strong>{compMap.rdp ?? "—"}</strong></span>
                          <span>SDP: <strong>{compMap.sdp ?? "—"}</strong></span>
                          <span>Whole: <strong>{compMap.whole_blood ?? "—"}</strong></span>
                          <span>Cryo: <strong>{compMap.cryoprecipitate ?? "—"}</strong></span>
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#64748B]">
                          Component-level stock unreported by this facility (never assumed zero).
                        </p>
                      )}
                      <p className="mt-1.5 text-[11px] text-[#64748B]">
                        Last Updated: {formatRelativeTime(b.lastUpdatedAt)}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3. HOSPITALS */}
      {(tab === "all" || tab === "hospitals") && (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-[18px] font-extrabold text-[#0F172A]">
            <Hospital className="h-5 w-5 text-[#7C3AED]" />
            Hospitals ({hospitalsList.length} within {radiusKm} km)
          </h3>
          {hospitalsList.length === 0 ? (
            <p className="rounded-2xl border border-[#E2E8F0] bg-white p-4 text-[13px] text-[#64748B]">
              No hospitals within {radiusKm} km. Try expanding the radius.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {hospitalsList.map((h) => (
                <article key={h.id} className="rounded-2xl border border-[#DDD6FE] bg-white p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold text-[#0F172A]">{h.name}</p>
                    <p className="text-[12px] text-[#64748B]">
                      {h.address} · <strong>{h.distanceKm} km</strong>
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {h.isDemoData && (
                      <span className="rounded-full bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-bold text-[#C2410C]">
                        Demo Data
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setLocationMode("hospital");
                        setHospitalName(h.name);
                        setOrigin(h.location);
                        setDetectedLabel(h.name);
                        if (demoMode) {
                          setDemoCenter(h.location);
                          setDemoCenterLabel(`${h.name} (Demo)`);
                        }
                      }}
                      className="text-[12px] font-bold text-[#7C3AED] hover:underline"
                    >
                      Use as center →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Simulated Demo Call Modal */}
      {callDialogDonor && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-[#0F172A]/55 p-4"
          onClick={() => setCallDialogDonor(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 text-center space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
              <Phone className="h-7 w-7" />
            </div>
            <h4 className="text-[18px] font-extrabold text-[#0F172A]">
              Simulated Call — {callDialogDonor.displayName}
            </h4>
            <p className="text-[16px] font-bold text-[#334155]">
              {callDialogDonor.demoPhone}
            </p>
            <p className="text-[12px] text-[#64748B]">
              Demo Data only — no real phone call or notification is sent.
            </p>
            <button
              type="button"
              onClick={() => setCallDialogDonor(null)}
              className="bc-btn-primary w-full"
            >
              Close Simulated Call
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
