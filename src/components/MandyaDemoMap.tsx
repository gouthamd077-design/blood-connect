"use client";

import { useEffect, useRef, useState } from "react";
import {
  Crosshair,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
} from "lucide-react";
import { haversineKm } from "@/lib/domain/blood";
import type {
  DemoBloodBankWithDistance,
  DemoCamp,
  DemoDonorWithDistance,
  DemoHospital,
} from "@/lib/demo/mandya-demo";

export type DemoMapFilter =
  | "all"
  | "donors"
  | "blood_banks"
  | "hospitals"
  | "camps";

export type DemoSelectedEntity =
  | { type: "donor"; id: string }
  | { type: "blood_bank"; id: string }
  | { type: "hospital"; id: string }
  | { type: "camp"; id: string }
  | null;

export function MandyaDemoMap({
  centerHospital,
  hospitals,
  donorsInRadius,
  bloodBanksInRadius,
  allBloodBanks,
  camps,
  radiusKm,
  filter,
  selected,
  onSelect,
  fullscreen,
  onToggleFullscreen,
}: {
  centerHospital: DemoHospital;
  hospitals: DemoHospital[];
  donorsInRadius: DemoDonorWithDistance[];
  bloodBanksInRadius: DemoBloodBankWithDistance[];
  allBloodBanks: DemoBloodBankWithDistance[];
  camps: DemoCamp[];
  radiusKm: number;
  filter: DemoMapFilter;
  selected: DemoSelectedEntity;
  onSelect: (entity: DemoSelectedEntity) => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const markerLayerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const circleRef = useRef<import("leaflet").Circle | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // Initialize Leaflet map once
  useEffect(() => {
    let active = true;
    void import("leaflet").then((L) => {
      if (!active || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;

      const map = L.map(containerRef.current, {
        center: [centerHospital.location.lat, centerHospital.location.lng],
        zoom: 12,
        zoomControl: false,
        scrollWheelZoom: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      circleRef.current = L.circle(
        [centerHospital.location.lat, centerHospital.location.lng],
        {
          radius: radiusKm * 1000,
          color: "#DC2626",
          weight: 2.5,
          dashArray: "9 7",
          fillColor: "#DC2626",
          fillOpacity: 0.08,
        }
      ).addTo(map);

      markerLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setMapReady(true);
    });

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerLayerRef.current = null;
        circleRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-invalidate map size when fullscreen toggles
  useEffect(() => {
    const id = window.setTimeout(() => {
      mapRef.current?.invalidateSize();
      if (circleRef.current && mapRef.current) {
        mapRef.current.fitBounds(circleRef.current.getBounds(), {
          padding: [36, 36],
          animate: true,
          maxZoom: 14,
        });
      }
    }, 140);
    return () => window.clearTimeout(id);
  }, [fullscreen]);

  // Update dashed red radius circle & smoothly zoom to fit whenever hospital or radius changes
  useEffect(() => {
    const map = mapRef.current;
    const circle = circleRef.current;
    if (!map || !circle || !mapReady) return;

    circle.setLatLng([centerHospital.location.lat, centerHospital.location.lng]);
    circle.setRadius(radiusKm * 1000);
    map.fitBounds(circle.getBounds(), {
      padding: [36, 36],
      animate: true,
      maxZoom: 14,
    });
  }, [
    centerHospital.location.lat,
    centerHospital.location.lng,
    radiusKm,
    mapReady,
  ]);

  // Draw colour-coded interactive markers
  useEffect(() => {
    const L = leafletRef.current;
    const group = markerLayerRef.current;
    if (!L || !group || !mapReady) return;

    group.clearLayers();

    const showHospitals = filter === "all" || filter === "hospitals";
    const showBanks = filter === "all" || filter === "blood_banks";
    const showDonors = filter === "all" || filter === "donors";
    const showCamps = filter === "all" || filter === "camps";

    // 1. RED — Hospitals (always keep Center Hospital visible as reference for radius!)
    for (const h of hospitals) {
      const isCenter = h.id === centerHospital.id;
      if (!showHospitals && !isCenter) continue;
      const isSel = selected?.type === "hospital" && selected.id === h.id;
      const icon = L.divIcon({
        className: "",
        html: `<div title="${h.name}" style="transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;cursor:pointer;">
          <div style="width:${isCenter || isSel ? 40 : 34}px;height:${isCenter || isSel ? 40 : 34}px;border-radius:12px;background:#DC2626;color:#fff;border:3px solid ${isSel ? "#0F172A" : "#fff"};box-shadow:0 6px 16px rgba(220,38,38,0.42);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:16px;">H</div>
          <span style="margin-top:2px;background:#0F172A;color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.2);">${
            isCenter ? "Center Hospital" : "Hospital"
          }</span>
        </div>`,
        iconSize: [0, 0],
      });
      const marker = L.marker([h.location.lat, h.location.lng], {
        icon,
        zIndexOffset: isCenter ? 1000 : 850,
      }).addTo(group);
      marker.on("click", () => onSelect({ type: "hospital", id: h.id }));
    }

    // 2. BLUE — Blood Banks (highlight banks inside radius; still show all when Blood Banks filter is active)
    if (showBanks) {
      const bankList = filter === "blood_banks" ? allBloodBanks : bloodBanksInRadius;
      for (const entry of bankList) {
        const b = entry.bank;
        const isSel = selected?.type === "blood_bank" && selected.id === b.id;
        const inRadius = entry.distanceKm <= radiusKm;
        const dotColor =
          b.scenario === "available"
            ? "#16A34A"
            : b.scenario === "limited"
              ? "#D97706"
              : "#DC2626";
        const icon = L.divIcon({
          className: "",
          html: `<div title="${b.name}" style="transform:translate(-50%,-50%);position:relative;cursor:pointer;opacity:${inRadius ? 1 : 0.72};">
            <div style="width:${isSel ? 42 : 34}px;height:${isSel ? 42 : 34}px;border-radius:10px;background:#2563EB;color:#fff;border:3px solid ${isSel ? "#0F172A" : "#fff"};box-shadow:0 5px 14px rgba(37,99,235,0.42);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;">
              +
            </div>
            <span style="position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:999px;background:${dotColor};border:2px solid #fff;"></span>
          </div>`,
          iconSize: [0, 0],
        });
        const marker = L.marker([b.location.lat, b.location.lng], {
          icon,
          zIndexOffset: isSel ? 950 : 720,
        }).addTo(group);
        marker.on("click", () => onSelect({ type: "blood_bank", id: b.id }));
      }
    }

    // 3. ORANGE — Donation Camps
    if (showCamps) {
      for (const c of camps) {
        const dist = haversineKm(centerHospital.location, c.location);
        if (filter !== "camps" && dist > Math.max(radiusKm, 25)) continue;
        const isSel = selected?.type === "camp" && selected.id === c.id;
        const icon = L.divIcon({
          className: "",
          html: `<div title="${c.name}" style="transform:translate(-50%,-50%);cursor:pointer;">
            <div style="width:${isSel ? 38 : 32}px;height:${isSel ? 38 : 32}px;border-radius:999px;background:#EA580C;color:#fff;border:3px solid ${isSel ? "#0F172A" : "#fff"};box-shadow:0 4px 12px rgba(234,88,12,0.42);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:10px;letter-spacing:0.02em;">
              CAMP
            </div>
          </div>`,
          iconSize: [0, 0],
        });
        const marker = L.marker([c.location.lat, c.location.lng], {
          icon,
          zIndexOffset: isSel ? 900 : 620,
        }).addTo(group);
        marker.on("click", () => onSelect({ type: "camp", id: c.id }));
      }
    }

    // 4. GREEN (Available) / PURPLE (Accepted or On My Way) — Individual Donors with blood group inside
    if (showDonors) {
      for (const entry of donorsInRadius) {
        const d = entry.donor;
        const isAccepted =
          d.responseStatus === "accepted" || d.responseStatus === "on_the_way";
        const isSel = selected?.type === "donor" && selected.id === d.id;
        const bg = isAccepted ? "#7C3AED" : "#16A34A";
        const ring = isAccepted
          ? "rgba(124,58,237,0.32)"
          : "rgba(22,163,74,0.32)";

        const icon = L.divIcon({
          className: "",
          html: `<div title="${d.name} (${d.bloodGroup}) - ${entry.distanceKm} km" style="transform:translate(-50%,-50%);position:relative;display:flex;flex-direction:column;align-items:center;cursor:pointer;">
            <div style="position:relative;display:flex;align-items:center;justify-content:center;">
              <span class="bc-radar-pulse" style="position:absolute;width:${isSel ? 58 : 50}px;height:${isSel ? 58 : 50}px;border-radius:999px;border:2px solid ${bg};"></span>
              <div style="width:${isSel ? 48 : 42}px;height:${isSel ? 48 : 42}px;border-radius:999px;background:${bg};color:#fff;border:3px solid ${isSel ? "#0F172A" : "#fff"};box-shadow:0 0 0 4px ${ring};display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="margin-bottom:1px;opacity:0.95;"><circle cx="12" cy="7" r="4"/><path d="M5.5 21a6.5 6.5 0 0 1 13 0"/></svg>
                <span style="font-weight:900;font-size:10px;letter-spacing:-0.02em;">${d.bloodGroup.replace("-", "−")}</span>
              </div>
              ${
                d.responseStatus === "on_the_way"
                  ? `<span style="position:absolute;bottom:-4px;right:-4px;background:#0F172A;color:#fff;font-size:8px;font-weight:800;padding:1px 4px;border-radius:999px;border:1.5px solid #fff;">OMW</span>`
                  : isAccepted
                    ? `<span style="position:absolute;bottom:-3px;right:-3px;background:#fff;color:#7C3AED;font-size:9px;font-weight:900;width:15px;height:15px;border-radius:999px;display:flex;align-items:center;justify-content:center;border:1.5px solid #7C3AED;">✓</span>`
                    : ""
              }
            </div>
            <span style="margin-top:3px;background:#fff;color:#0F172A;border:1px solid ${bg};font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,0.12);">
              ${d.name} · ${entry.distanceKm} km
            </span>
          </div>`,
          iconSize: [0, 0],
        });
        const marker = L.marker([d.location.lat, d.location.lng], {
          icon,
          zIndexOffset: isSel ? 980 : isAccepted ? 860 : 750,
        }).addTo(group);
        marker.on("click", () => onSelect({ type: "donor", id: d.id }));
      }
    }
  }, [
    mapReady,
    filter,
    hospitals,
    centerHospital,
    bloodBanksInRadius,
    allBloodBanks,
    camps,
    donorsInRadius,
    radiusKm,
    selected,
    onSelect,
  ]);

  function zoomIn() {
    mapRef.current?.zoomIn();
  }
  function zoomOut() {
    mapRef.current?.zoomOut();
  }
  function recenter() {
    if (!mapRef.current || !circleRef.current) return;
    mapRef.current.fitBounds(circleRef.current.getBounds(), {
      padding: [36, 36],
      animate: true,
      maxZoom: 14,
    });
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#CBD5E1] bg-[#E2E8F0]">
      <div
        ref={containerRef}
        className={fullscreen ? "h-[68vh] w-full" : "h-[430px] w-full sm:h-[490px]"}
        aria-label="Interactive Mandya blood donor, blood bank, hospital, and camp map"
      />

      {/* Top-right Map Controls: Zoom In, Zoom Out, Recenter, Fullscreen */}
      <div className="absolute right-3 top-3 z-[450] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={zoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white/95 text-[#0F172A] shadow-md hover:border-[#DC2626] hover:text-[#DC2626]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={zoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white/95 text-[#0F172A] shadow-md hover:border-[#DC2626] hover:text-[#DC2626]"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={recenter}
          aria-label="Recenter map"
          title="Recenter on selected hospital & radius"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white/95 text-[#0F172A] shadow-md hover:border-[#DC2626] hover:text-[#DC2626]"
        >
          <Crosshair className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={fullscreen ? "Exit full screen" : "Full screen map"}
          title={fullscreen ? "Exit full screen" : "Full screen map"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white/95 text-[#0F172A] shadow-md hover:border-[#DC2626] hover:text-[#DC2626]"
        >
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Top-left Live Radius Badge */}
      <div className="pointer-events-none absolute left-3 top-3 z-[450] flex flex-wrap gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FECACA] bg-white/95 px-3 py-1 text-[12px] font-extrabold text-[#B91C1C] shadow-md">
          <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
          {radiusKm} km radius · {donorsInRadius.length} donor
          {donorsInRadius.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Bottom Legend Bar */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[11px] font-semibold text-[#334155]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-[#16A34A]" />
          Available Individual Donor
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-[#7C3AED]" />
          Accepted Donor
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[4px] bg-[#DC2626] text-[9px] font-black text-white">
            H
          </span>
          Hospital
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[4px] bg-[#2563EB] text-[10px] font-black text-white">
            +
          </span>
          Blood Bank
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-[#EA580C]" />
          Donation Camp
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#B91C1C]">
          <span className="inline-block w-4 border-t-2 border-dashed border-[#DC2626]" />
          Search Radius ({radiusKm} km)
        </span>
      </div>
    </div>
  );
}
