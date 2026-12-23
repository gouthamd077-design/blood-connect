"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Building2,
  Droplet,
  Maximize2,
  MessageSquare,
  Minimize2,
  Navigation,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { BLOOD_COMPONENTS, BLOOD_GROUPS, formatBloodGroup } from "@/lib/domain/blood";
import { formatRelativeTime } from "@/lib/format";
import type { BloodComponent, GeoPoint } from "@/lib/types";

interface DonorMapItem {
  donorId: string;
  donorUid: string;
  displayName: string;
  photoUrl: string | null;
  bloodGroup: string;
  distanceKm: number;
  locality: string;
  approxLocation: GeoPoint;
  markerState: "available" | "accepted" | "on_the_way";
  availabilityStatus: string;
  lastConfirmedAt: string | null;
  contactVerified: boolean;
  verifiedDonationCount: number;
  preferredRadiusKm: number;
  responseStatus: string;
  compatible: boolean;
  canCall: boolean;
  sharedPhone: string | null;
  sharedEmail: string | null;
}

interface CentreMapItem {
  id: string;
  name: string;
  type: "hospital" | "blood_bank";
  district: string;
  address: string;
  phone: string;
  distanceKm: number;
  location: GeoPoint;
  availableUnits: number | null;
  freshnessState: string;
  dataSource: string;
  locationPrecision: string;
}

interface DonorMapPayload {
  ok: boolean;
  isDemoMode: boolean;
  isVerifiedRequest: boolean;
  requestId: string;
  hospital: {
    name: string;
    locality: string;
    location: GeoPoint;
    bloodGroup: string;
    bloodComponent: BloodComponent;
    unitsRequested: number;
    status: string;
  };
  radiusKm: number;
  updatedAt: string;
  counts: {
    availableDonors: number;
    matchingDonors: number;
    donorsNotified: number;
    donorsAccepted: number;
    donorsOnTheWay: number;
  };
  donors: DonorMapItem[];
  centres: CentreMapItem[];
}

type LayerFilter = "all" | "donors" | "blood_banks" | "hospitals";
type ViewMode = "combined" | "map" | "list";

function markerColor(state: DonorMapItem["markerState"]) {
  if (state === "on_the_way") return { bg: "#EA580C", ring: "rgba(234,88,12,0.28)", label: "On the way" };
  if (state === "accepted") return { bg: "#2563EB", ring: "rgba(37,99,235,0.28)", label: "Accepted" };
  return { bg: "#16A34A", ring: "rgba(22,163,74,0.32)", label: "Available" };
}

export function InteractiveDonorMap({
  requestId,
  initialRadiusKm = 5,
  initialBloodGroup = "",
  initialComponent = "",
}: {
  requestId: string;
  initialRadiusKm?: number;
  initialBloodGroup?: string;
  initialComponent?: string;
}) {
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerGroupRef = useRef<import("leaflet").LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);

  const [data, setData] = useState<DonorMapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(
    [5, 10, 25].includes(initialRadiusKm) ? initialRadiusKm : 5
  );
  const [layer, setLayer] = useState<LayerFilter>("donors");
  const [viewMode, setViewMode] = useState<ViewMode>("combined");
  const [groupFilter, setGroupFilter] = useState<string>(initialBloodGroup);
  const [compFilter, setCompFilter] = useState<string>(initialComponent);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [acceptedOnly, setAcceptedOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [selectedDonorId, setSelectedDonorId] = useState<string | null>(null);
  const [inviteNote, setInviteNote] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(12);
  const [mapReady, setMapReady] = useState(false);

  const mapQuery = useMemo(() => {
    const qs = new URLSearchParams();
    qs.set("radius", String(radiusKm));
    if (groupFilter) qs.set("group", groupFilter);
    if (compFilter) qs.set("component", compFilter);
    if (availableOnly) qs.set("availableOnly", "true");
    if (acceptedOnly) qs.set("acceptedOnly", "true");
    if (verifiedOnly) qs.set("verifiedOnly", "true");
    return qs.toString();
  }, [radiusKm, groupFilter, compFilter, availableOnly, acceptedOnly, verifiedOnly]);

  const loadMapData = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/requests/${requestId}/nearby-donors?${mapQuery}`,
        { cache: "no-store" }
      );
      const json = (await res.json()) as DonorMapPayload & { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not load nearby donor map.");
        return;
      }
      setData(json);
      setError(null);
    } catch {
      setError("Network error while refreshing nearby donor map.");
    } finally {
      setLoading(false);
    }
  }, [requestId, mapQuery]);

  // Initial fetch + filter-change fetch + 15-second live polling (all state updates happen asynchronously after fetch)
  useEffect(() => {
    let active = true;
    const fetchOnce = async () => {
      try {
        const res = await fetch(
          `/api/requests/${requestId}/nearby-donors?${mapQuery}`,
          { cache: "no-store" }
        );
        const json = (await res.json()) as DonorMapPayload & { error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? "Could not load nearby donor map.");
          return;
        }
        setData(json);
        setError(null);
      } catch {
        if (!active) return;
        setError("Network error while refreshing nearby donor map.");
      } finally {
        if (active) setLoading(false);
      }
    };
    const timer = window.setTimeout(() => {
      void fetchOnce();
    }, 0);
    const intervalId = window.setInterval(() => {
      void fetchOnce();
    }, 15_000);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(intervalId);
    };
  }, [requestId, mapQuery]);

  // Initialize Leaflet map once
  useEffect(() => {
    let mounted = true;
    async function init() {
      if (!mapDivRef.current || mapRef.current) return;
      const L = await import("leaflet");
      if (!mounted || !mapDivRef.current) return;
      leafletRef.current = L;

      const center = data?.hospital.location ?? { lat: 12.5218, lng: 76.8951 };
      const map = L.map(mapDivRef.current, {
        center: [center.lat, center.lng],
        zoom: radiusKm <= 5 ? 13 : radiusKm <= 10 ? 12 : 11,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      map.on("zoomend", () => setZoomLevel(map.getZoom()));

      layerGroupRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setMapReady(true);
    }
    if (viewMode !== "list") {
      void init();
    }
    return () => {
      mounted = false;
    };
  }, [viewMode, data?.hospital.location, radiusKm]);

  // Cleanup map on unmount or switching to list-only
  useEffect(() => {
    if (viewMode === "list" && mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      setMapReady(false);
    }
  }, [viewMode]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Re-invalidate map size when toggling fullscreen
  useEffect(() => {
    const id = window.setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 120);
    return () => window.clearTimeout(id);
  }, [fullscreen, viewMode]);

  const filteredCentres = useMemo(() => {
    if (!data) return [];
    return data.centres.filter((c) => {
      if (layer === "donors") return false;
      if (layer === "blood_banks") return c.type === "blood_bank";
      if (layer === "hospitals") return c.type === "hospital";
      return true;
    });
  }, [data, layer]);

  const showDonors = layer === "all" || layer === "donors";

  // Draw hospital pin, animated radius circle, blood bank bag icons, & clustered donor markers
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group || !data) return;

    group.clearLayers();
    const h = data.hospital.location;

    // Animated expanding radius boundary
    L.circle([h.lat, h.lng], {
      radius: radiusKm * 1000,
      color: "#DC2626",
      weight: 2,
      dashArray: "8 6",
      fillColor: "#DC2626",
      fillOpacity: 0.08,
    }).addTo(group);

    // Subtle inner reference rings (5 km / 10 km) when viewing larger radius
    if (radiusKm > 5) {
      L.circle([h.lat, h.lng], {
        radius: 5000,
        color: "#DC2626",
        weight: 1,
        opacity: 0.35,
        fillOpacity: 0,
      }).addTo(group);
    }
    if (radiusKm > 10) {
      L.circle([h.lat, h.lng], {
        radius: 10000,
        color: "#DC2626",
        weight: 1,
        opacity: 0.3,
        fillOpacity: 0,
      }).addTo(group);
    }

    // Center Red Hospital Pin
    const hospIcon = L.divIcon({
      className: "",
      html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <div style="width:40px;height:40px;border-radius:14px;background:#DC2626;color:#fff;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 8px 20px rgba(220,38,38,0.4);font-weight:800;font-size:18px;">H</div>
        <div style="margin-top:2px;background:#0F172A;color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:999px;white-space:nowrap;">${data.hospital.name.slice(0, 22)}</div>
      </div>`,
      iconSize: [0, 0],
    });
    L.marker([h.lat, h.lng], { icon: hospIcon, zIndexOffset: 900 }).addTo(group);

    // Blood Banks & Hospitals (blood bag icon / hospital icon)
    for (const c of filteredCentres) {
      const isBank = c.type === "blood_bank";
      const icon = L.divIcon({
        className: "",
        html: `<div style="transform:translate(-50%,-50%);width:30px;height:30px;border-radius:10px;background:${isBank ? "#991B1B" : "#475569"};color:#fff;border:2px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.22);display:flex;align-items:center;justify-content:center;font-size:13px;" title="${c.name}">
          ${isBank ? "🩸" : "+"}
        </div>`,
        iconSize: [0, 0],
      });
      const marker = L.marker([c.location.lat, c.location.lng], { icon }).addTo(group);
      marker.bindPopup(
        `<div style="min-width:190px;font-family:inherit;">
          <strong style="color:#0F172A;font-size:13px;">${c.name}</strong><br/>
          <span style="color:#64748B;font-size:11px;">${isBank ? "Blood Bank" : "Hospital"} · ${c.distanceKm.toFixed(1)} km</span><br/>
          <span style="color:#475569;font-size:11px;">${c.address}</span><br/>
          <span style="color:${c.freshnessState === "available" ? "#15803D" : "#64748B"};font-weight:700;font-size:11px;">
            ${c.dataSource === "ogd_sep_2015" ? "Historic dir. · stock unreported" : c.availableUnits !== null ? `${c.availableUnits} unit(s) reported` : "Stock unreported"}
          </span>
          ${c.phone ? `<br/><a href="tel:${c.phone.split(/[,;/]/)[0]?.replace(/\s+/g, "")}" style="color:#DC2626;font-weight:700;font-size:11px;">Call ${c.phone}</a>` : ""}
        </div>`
      );
    }

    // Individual Donor Markers (lightweight grid clustering when zoom <= 11)
    if (showDonors) {
      const donors = data.donors;
      if (zoomLevel <= 11 && donors.length > 6) {
        const clusters = new Map<string, DonorMapItem[]>();
        for (const d of donors) {
          const key = `${Math.round(d.approxLocation.lat * 25)}_${Math.round(d.approxLocation.lng * 25)}`;
          const arr = clusters.get(key) ?? [];
          arr.push(d);
          clusters.set(key, arr);
        }
        for (const members of clusters.values()) {
          const avgLat = members.reduce((s, m) => s + m.approxLocation.lat, 0) / members.length;
          const avgLng = members.reduce((s, m) => s + m.approxLocation.lng, 0) / members.length;
          if (members.length === 1) {
            const d = members[0]!;
            const col = markerColor(d.markerState);
            const selected = d.donorId === selectedDonorId;
            const dIcon = L.divIcon({
              className: "",
              html: `<div style="transform:translate(-50%,-50%);position:relative;display:flex;align-items:center;justify-content:center;">
                ${d.markerState === "available" ? `<span class="bc-radar-pulse" style="position:absolute;width:44px;height:44px;border-radius:999px;border:2px solid ${col.bg};"></span>` : ""}
                <div style="width:${selected ? 42 : 34}px;height:${selected ? 42 : 34}px;border-radius:999px;background:${col.bg};color:#fff;border:3px solid ${selected ? "#0F172A" : "#fff"};box-shadow:0 0 0 4px ${col.ring};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:11px;cursor:pointer;">
                  ${d.bloodGroup.replace("-", "−")}
                </div>
              </div>`,
              iconSize: [0, 0],
            });
            const m = L.marker([avgLat, avgLng], { icon: dIcon, zIndexOffset: selected ? 800 : 500 }).addTo(group);
            m.on("click", () => setSelectedDonorId(d.donorId));
          } else {
            const cIcon = L.divIcon({
              className: "",
              html: `<div style="transform:translate(-50%,-50%);width:40px;height:40px;border-radius:999px;background:#16A34A;color:#fff;border:3px solid #fff;box-shadow:0 0 0 5px rgba(22,163,74,0.28);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;cursor:pointer;">
                ${members.length}
              </div>`,
              iconSize: [0, 0],
            });
            const m = L.marker([avgLat, avgLng], { icon: cIcon, zIndexOffset: 600 }).addTo(group);
            m.on("click", () => map.setView([avgLat, avgLng], Math.min(14, map.getZoom() + 2)));
          }
        }
      } else {
        for (const d of donors) {
          const col = markerColor(d.markerState);
          const selected = d.donorId === selectedDonorId;
          const dIcon = L.divIcon({
            className: "",
            html: `<div style="transform:translate(-50%,-50%);position:relative;display:flex;align-items:center;justify-content:center;">
              ${d.markerState === "available" ? `<span class="bc-radar-pulse" style="position:absolute;width:44px;height:44px;border-radius:999px;border:2px solid ${col.bg};"></span>` : ""}
              <div style="width:${selected ? 44 : 36}px;height:${selected ? 44 : 36}px;border-radius:999px;background:${col.bg};color:#fff;border:3px solid ${selected ? "#0F172A" : "#fff"};box-shadow:0 0 0 4px ${col.ring};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;cursor:pointer;">
                ${d.bloodGroup.replace("-", "−")}
              </div>
            </div>`,
            iconSize: [0, 0],
          });
          const m = L.marker([d.approxLocation.lat, d.approxLocation.lng], {
            icon: dIcon,
            zIndexOffset: selected ? 800 : 500,
          }).addTo(group);
          m.on("click", () => setSelectedDonorId(d.donorId));
        }
      }
    }
  }, [data, radiusKm, filteredCentres, showDonors, selectedDonorId, zoomLevel, mapReady]);

  // Smooth zoom/recenter only on radius change, hospital coordinate change, or initial map mount
  const hospitalLat = data?.hospital.location.lat;
  const hospitalLng = data?.hospital.location.lng;
  useEffect(() => {
    if (!mapRef.current || !mapReady || hospitalLat === undefined || hospitalLng === undefined) return;
    const z = radiusKm <= 5 ? 13 : radiusKm <= 10 ? 12 : 11;
    mapRef.current.setView([hospitalLat, hospitalLng], z, { animate: true });
  }, [radiusKm, hospitalLat, hospitalLng, mapReady]);

  function recenterHospital() {
    if (!mapRef.current || !data) return;
    const h = data.hospital.location;
    const z = radiusKm <= 5 ? 13 : radiusKm <= 10 ? 12 : 11;
    mapRef.current.setView([h.lat, h.lng], z, { animate: true });
  }

  function focusDonor(d: DonorMapItem) {
    setSelectedDonorId(d.donorId);
    setActionMsg(null);
    setActionErr(null);
    if (mapRef.current) {
      mapRef.current.setView([d.approxLocation.lat, d.approxLocation.lng], Math.max(13, mapRef.current.getZoom()), { animate: true });
    }
  }

  async function requestDonation(donor: DonorMapItem) {
    setInviting(true);
    setActionMsg(null);
    setActionErr(null);
    try {
      const res = await fetch(`/api/requests/${requestId}/invite-donor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donorUid: donor.donorUid,
          message: inviteNote.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { error?: string; alreadyInvited?: boolean };
      if (!res.ok) throw new Error(json.error ?? "Could not invite donor.");
      setActionMsg(
        json.alreadyInvited
          ? `${donor.displayName} was already notified for this request.`
          : `Donation request sent privately to ${donor.displayName}.`
      );
      setInviteNote("");
      await loadMapData();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : "Invitation failed.");
    } finally {
      setInviting(false);
    }
  }

  const selectedDonor = useMemo(
    () => data?.donors.find((d) => d.donorId === selectedDonorId) ?? null,
    [data, selectedDonorId]
  );

  if (loading && !data) {
    return (
      <section className="bc-card bg-white p-6 text-[14px] text-[#64748B]">
        Loading interactive nearby donor map…
      </section>
    );
  }

  if (error) {
    return (
      <section className="bc-card border-[#FECACA] bg-[#FEF2F2] p-5 text-[14px] text-[#B91C1C]">
        {error}
      </section>
    );
  }

  if (!data) return null;

  return (
    <section
      className={`${
        fullscreen
          ? "fixed inset-0 z-[90] overflow-y-auto bg-[#F8FAFC] p-4 sm:p-6"
          : "bc-card-elevated bg-white p-5 sm:p-6"
      } space-y-4`}
      aria-label="Interactive nearby blood donor map"
    >
      {/* Header & Live Counts */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] font-extrabold text-[#0F172A]">
              Live Nearby Donors &amp; Centres Map
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Approximate privacy-fuzzed pins
            </span>
            {data.isDemoMode && (
              <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]">
                Demo dataset
              </span>
            )}
          </div>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Centered on <strong>{data.hospital.name}</strong> · Auto-refreshes
            every 15s · Exact home coordinates are never exposed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={recenterHospital}
            className="bc-btn-neutral !min-h-[38px] !px-3 !text-[12px]"
          >
            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
            Recenter Hospital
          </button>
          <button
            type="button"
            onClick={() => void loadMapData()}
            className="bc-btn-neutral !min-h-[38px] !px-3 !text-[12px]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            className="bc-btn-neutral !min-h-[38px] !px-3 !text-[12px]"
          >
            {fullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {fullscreen ? "Exit" : "Full screen"}
          </button>
        </div>
      </div>

      {/* Real Database Counts */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-center">
          <p className="text-[20px] font-extrabold text-[#16A34A]">
            {data.counts.availableDonors}
          </p>
          <p className="text-[11px] font-semibold text-[#15803D]">Available donors</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center">
          <p className="text-[20px] font-extrabold text-[#0F172A]">
            {data.counts.matchingDonors}
          </p>
          <p className="text-[11px] font-semibold text-[#475569]">Matching donors</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center">
          <p className="text-[20px] font-extrabold text-[#0F172A]">
            {data.counts.donorsNotified}
          </p>
          <p className="text-[11px] font-semibold text-[#475569]">Donors notified</p>
        </div>
        <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-center">
          <p className="text-[20px] font-extrabold text-[#2563EB]">
            {data.counts.donorsAccepted}
            {data.counts.donorsOnTheWay > 0 ? ` (${data.counts.donorsOnTheWay} travelling)` : ""}
          </p>
          <p className="text-[11px] font-semibold text-[#1D4ED8]">Donors accepted</p>
        </div>
      </div>

      {/* Filters & View Switcher */}
      <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Layer Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "All"],
                ["donors", "Individual Donors"],
                ["blood_banks", "Blood Banks"],
                ["hospitals", "Hospitals"],
              ] as Array<[LayerFilter, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setLayer(val)}
                className={`rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors cursor-pointer ${
                  layer === val
                    ? "bg-[#0F172A] text-white"
                    : "bg-white text-[#475569] border border-[#E2E8F0] hover:border-[#DC2626]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Radius Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase text-[#64748B]">Radius:</span>
            {[5, 10, 25].map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => setRadiusKm(km)}
                className={`rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors cursor-pointer ${
                  radiusKm === km
                    ? "bg-[#DC2626] text-white"
                    : "bg-white text-[#0F172A] border border-[#E2E8F0] hover:border-[#DC2626]"
                }`}
              >
                {km} km
              </button>
            ))}
          </div>

          {/* View Mode */}
          <div className="flex gap-1">
            {(
              [
                ["combined", "Combined"],
                ["map", "Map"],
                ["list", "List"],
              ] as Array<[ViewMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                  viewMode === m
                    ? "bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]"
                    : "bg-white text-[#64748B] border border-[#E2E8F0]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[12px]">
          <select
            aria-label="Filter donor blood group"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] font-semibold"
          >
            <option value="">Matching groups</option>
            <option value="ALL">All blood groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {formatBloodGroup(bg)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter blood component"
            value={compFilter}
            onChange={(e) => setCompFilter(e.target.value)}
            className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] font-semibold"
          >
            <option value="">Request component</option>
            {BLOOD_COMPONENTS.filter((c) => c.id !== "other" && c.id !== "not_sure").map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortLabel}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 font-semibold text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="accent-[#DC2626]"
            />
            Available only
          </label>
          <label className="inline-flex items-center gap-1.5 font-semibold text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="accent-[#DC2626]"
            />
            Verified contacts
          </label>
          <label className="inline-flex items-center gap-1.5 font-semibold text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedOnly}
              onChange={(e) => setAcceptedOnly(e.target.checked)}
              className="accent-[#DC2626]"
            />
            Accepted donors
          </label>
        </div>
      </div>

      {!data.isVerifiedRequest && (
        <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[13px] font-medium text-[#92400E]">
          Individual donor markers appear once this request is hospital-verified.
        </p>
      )}

      {/* Map + Selected Donor Sheet + Legend */}
      {viewMode !== "list" && (
        <div className="relative overflow-hidden rounded-2xl border border-[#CBD5E1]">
          <div
            ref={mapDivRef}
            className={`w-full ${fullscreen ? "h-[56vh]" : "h-[380px] sm:h-[440px]"}`}
          />

          {/* Map Legend */}
          <div className="flex flex-wrap items-center gap-3 border-t border-[#E2E8F0] bg-white px-4 py-2 text-[11px] font-semibold text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-[#16A34A]" /> Available donor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-[#2563EB]" /> Accepted donor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-[#EA580C]" /> On the way
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded bg-[#DC2626] text-[9px] text-white font-bold">H</span> Hospital
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Droplet className="h-3.5 w-3.5 text-[#991B1B] fill-[#991B1B]" aria-hidden="true" /> Blood bank
            </span>
          </div>

          {/* Mobile-friendly Bottom Sheet / Donor Information Popup */}
          {selectedDonor && (
            <div className="border-t border-[#E2E8F0] bg-white p-4 shadow-lg sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-[14px] font-extrabold text-white"
                    style={{ backgroundColor: markerColor(selectedDonor.markerState).bg }}
                  >
                    {selectedDonor.bloodGroup.replace("-", "−")}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-[16px] font-extrabold text-[#0F172A]">
                        {selectedDonor.displayName}
                      </h3>
                      {selectedDonor.contactVerified && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#F0FDF4] px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                          <BadgeCheck className="h-3 w-3" aria-hidden="true" /> Verified contact
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#64748B]">
                      {selectedDonor.locality} · ≈ {selectedDonor.distanceKm.toFixed(1)} km from hospital ·{" "}
                      {selectedDonor.availabilityStatus}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Confirmed {formatRelativeTime(selectedDonor.lastConfirmedAt)} ·{" "}
                      {selectedDonor.verifiedDonationCount} verified donation(s) · Max travel {selectedDonor.preferredRadiusKm} km · Response: <strong>{selectedDonor.responseStatus}</strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDonorId(null)}
                  aria-label="Close donor popup"
                  className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {selectedDonor.canCall && selectedDonor.sharedPhone ? (
                  <a
                    href={`tel:${selectedDonor.sharedPhone.replace(/\s+/g, "")}`}
                    className="bc-btn-primary !bg-[#16A34A] !border-[#16A34A] !min-h-[40px] !px-4 !text-[13px]"
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    Call Donor ({selectedDonor.sharedPhone})
                  </a>
                ) : (
                  <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12px] font-semibold text-[#64748B]">
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    Call unlocks after donor accepts
                  </span>
                )}

                {selectedDonor.canCall && selectedDonor.sharedPhone ? (
                  <a
                    href={`sms:${selectedDonor.sharedPhone.replace(/\s+/g, "")}`}
                    className="bc-btn-neutral !min-h-[40px] !px-4 !text-[13px]"
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    Send Message
                  </a>
                ) : null}

                {selectedDonor.responseStatus === "none" && (
                  <div className="flex flex-1 flex-wrap items-center gap-2 min-w-[220px]">
                    <input
                      type="text"
                      value={inviteNote}
                      onChange={(e) => setInviteNote(e.target.value)}
                      placeholder="Optional note for donor"
                      className="bc-input !min-h-[40px] !text-[13px] flex-1"
                    />
                    <button
                      type="button"
                      disabled={inviting}
                      onClick={() => void requestDonation(selectedDonor)}
                      className="bc-btn-primary !min-h-[40px] !px-4 !text-[13px]"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      {inviting ? "Sending…" : "Request Donation"}
                    </button>
                  </div>
                )}
              </div>

              {actionMsg && (
                <p role="status" className="mt-2 text-[12px] font-semibold text-[#15803D]">
                  {actionMsg}
                </p>
              )}
              {actionErr && (
                <p role="alert" className="mt-2 text-[12px] font-semibold text-[#B91C1C]">
                  {actionErr}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Swipeable Donor Cards Strip / List View */}
      {viewMode !== "map" && showDonors && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-bold text-[#0F172A]">
              Nearby consenting donors ({data.donors.length} within {radiusKm} km)
            </h3>
            <span className="text-[11px] text-[#64748B]">
              Final medical eligibility decided at the blood centre
            </span>
          </div>

          {data.donors.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-center text-[13px] text-[#64748B]">
              No matching available donors within {radiusKm} km right now.{" "}
              {radiusKm < 25 && (
                <button
                  type="button"
                  onClick={() => setRadiusKm(radiusKm < 10 ? 10 : 25)}
                  className="font-bold text-[#DC2626] hover:underline cursor-pointer"
                >
                  Expand search to {radiusKm < 10 ? "10 km" : "25 km"} →
                </button>
              )}
            </div>
          ) : (
            <div
              className={
                viewMode === "list"
                  ? "grid gap-3 md:grid-cols-2"
                  : "flex gap-3 overflow-x-auto pb-2 snap-x"
              }
            >
              {data.donors.map((d) => {
                const col = markerColor(d.markerState);
                const selected = d.donorId === selectedDonorId;
                return (
                  <button
                    key={d.donorId}
                    type="button"
                    onClick={() => focusDonor(d)}
                    className={`snap-start text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                      viewMode === "combined" ? "min-w-[260px] shrink-0" : ""
                    } ${
                      selected
                        ? "border-[#DC2626] bg-[#FEF2F2] shadow-md"
                        : "border-[#E2E8F0] bg-white hover:border-[#DC2626]/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[15px] font-bold text-[#0F172A]">
                          {d.displayName}
                        </p>
                        <p className="text-[12px] text-[#64748B]">
                          {d.locality} · ≈ {d.distanceKm.toFixed(1)} km
                        </p>
                      </div>
                      <span
                        className="rounded-xl px-2.5 py-1 text-[12px] font-extrabold text-white"
                        style={{ backgroundColor: col.bg }}
                      >
                        {d.bloodGroup.replace("-", "−")}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className="rounded-full px-2 py-0.5 font-bold text-white"
                        style={{ backgroundColor: col.bg }}
                      >
                        {col.label}
                      </span>
                      <span className="text-[#64748B]">
                        Confirmed {formatRelativeTime(d.lastConfirmedAt)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Blood Banks summary in list view */}
      {viewMode === "list" && filteredCentres.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <h3 className="text-[14px] font-bold text-[#0F172A]">
            Nearby blood banks &amp; hospitals ({filteredCentres.length})
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            {filteredCentres.slice(0, 12).map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4"
              >
                <div>
                  <p className="text-[14px] font-bold text-[#0F172A]">{c.name}</p>
                  <p className="text-[12px] text-[#64748B]">
                    {c.type === "blood_bank" ? "Blood Bank" : "Hospital"} · {c.distanceKm.toFixed(1)} km
                  </p>
                </div>
                <Building2 className="h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
