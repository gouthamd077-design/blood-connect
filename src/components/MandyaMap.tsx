"use client";

import { useEffect, useRef, useState } from "react";
import type { GeoPoint } from "@/lib/types";
import { KARNATAKA_VIEWPORT } from "@/lib/domain/blood";
import { MapPin, AlertTriangle } from "lucide-react";

export interface MapMarkerItem {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  lat: number;
  lng: number;
  tone?: "verified" | "pending" | "unavailable" | "brand";
}

interface MandyaMapProps {
  center?: GeoPoint;
  zoom?: number;
  markers?: MapMarkerItem[];
  heightClass?: string;
  pickerMode?: boolean;
  selectedPin?: GeoPoint;
  onSelectPin?: (pin: GeoPoint) => void;
  onSelectMarker?: (id: string) => void;
  radiusCircleKm?: number;
  showOriginMarker?: boolean;
  autoZoomToRadius?: boolean;
  ariaLabel?: string;
}

export function zoomForRadiusKm(radiusKm?: number): number {
  if (!radiusKm || radiusKm <= 0) return 12;
  if (radiusKm <= 5) return 12;
  if (radiusKm <= 10) return 11;
  if (radiusKm <= 25) return 10;
  if (radiusKm <= 60) return 9;
  if (radiusKm <= 150) return 8;
  if (radiusKm <= 320) return 7;
  return 6;
}

export function MandyaMap({
  center = KARNATAKA_VIEWPORT,
  zoom = 12,
  markers = [],
  heightClass = "h-[360px]",
  pickerMode = false,
  selectedPin,
  onSelectPin,
  onSelectMarker,
  radiusCircleKm,
  showOriginMarker = false,
  autoZoomToRadius = false,
  ariaLabel,
}: MandyaMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerGroupRef = useRef<import("leaflet").LayerGroup | null>(null);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    let active = true;
    async function init() {
      const L = await import("leaflet");
      if (!active || !containerRef.current || mapRef.current) return;

      const map = L.map(containerRef.current, {
        center: [center.lat, center.lng],
        zoom: autoZoomToRadius ? zoomForRadiusKm(radiusCircleKm) : zoom,
        scrollWheelZoom: false,
      });

      const tileLayer = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 18,
        }
      );

      let errors = 0;
      tileLayer.on("tileerror", () => {
        errors += 1;
        if (errors >= 3 && active) setTileError(true);
      });
      tileLayer.addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;

      if (pickerMode && onSelectPin) {
        map.on("click", (e) => {
          onSelectPin({
            lat: Number(e.latlng.lat.toFixed(5)),
            lng: Number(e.latlng.lng.toFixed(5)),
          });
        });
      }

      // Render initial markers
      renderLayers(L, group);
    }

    async function renderLayers(
      L: typeof import("leaflet"),
      group: import("leaflet").LayerGroup
    ) {
      group.clearLayers();
      const toneColor = (tone?: MapMarkerItem["tone"]) => {
        switch (tone) {
          case "verified":
            return "#18834B";
          case "pending":
            return "#D99A36";
          case "unavailable":
            return "#526074";
          default:
            return "#BE2142";
        }
      };

      if (radiusCircleKm && radiusCircleKm > 0) {
        L.circle([center.lat, center.lng], {
          radius: radiusCircleKm * 1000,
          color: "#BE2142",
          fillColor: "#BE2142",
          fillOpacity: 0.05,
          weight: 1.5,
          dashArray: "6 6",
        }).addTo(group);
      }

      if (showOriginMarker) {
        const originIcon = L.divIcon({
          className: "bc-origin-pin",
          html: `<div style="width:16px;height:16px;border-radius:999px;background:#19283E;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(25,40,62,0.45);"></div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
        L.marker([center.lat, center.lng], { icon: originIcon })
          .addTo(group)
          .bindPopup(
            `<div style="font-family:inherit;font-size:13px;"><strong>Search location</strong><br/>${center.lat.toFixed(
              4
            )}, ${center.lng.toFixed(4)}</div>`
          );
      }

      for (const m of markers) {
        const icon = L.divIcon({
          className: "bc-custom-pin",
          html: `<div style="width:18px;height:18px;border-radius:999px;background:${toneColor(
            m.tone
          )};border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(25,40,62,0.35);"></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });
        const marker = L.marker([m.lat, m.lng], { icon }).addTo(group);
        const safeTitle = m.title.replace(/</g, "&lt;");
        const safeSub = (m.subtitle ?? "").replace(/</g, "&lt;");
        const safeBadge = (m.badge ?? "").replace(/</g, "&lt;");
        marker.bindPopup(
          `<div style="font-family:inherit;min-width:160px;">
            <div style="font-weight:700;color:#19283E;font-size:14px;">${safeTitle}</div>
            ${safeSub ? `<div style="color:#526074;font-size:12px;margin-top:2px;">${safeSub}</div>` : ""}
            ${safeBadge ? `<div style="margin-top:6px;font-weight:600;color:#BE2142;font-size:12px;">${safeBadge}</div>` : ""}
          </div>`
        );
        if (onSelectMarker) {
          marker.on("click", () => onSelectMarker(m.id));
        }
      }

      if (pickerMode && selectedPin) {
        const pinIcon = L.divIcon({
          className: "bc-selected-pin",
          html: `<div style="width:22px;height:22px;border-radius:999px;background:#BE2142;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(190,33,66,0.45);"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        L.marker([selectedPin.lat, selectedPin.lng], { icon: pinIcon })
          .addTo(group)
          .bindPopup("Selected location pin");
      }
    }

    init();

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
    // Intentionally initialize once per mount; marker/center updates handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    async function sync() {
      if (!mapRef.current || !layerGroupRef.current) return;
      const L = await import("leaflet");
      if (!active || !mapRef.current || !layerGroupRef.current) return;
      const map = mapRef.current;
      const group = layerGroupRef.current;

      const targetZoom = autoZoomToRadius ? zoomForRadiusKm(radiusCircleKm) : map.getZoom();
      map.setView([center.lat, center.lng], targetZoom);
      group.clearLayers();

      const toneColor = (tone?: MapMarkerItem["tone"]) => {
        switch (tone) {
          case "verified":
            return "#18834B";
          case "pending":
            return "#D99A36";
          case "unavailable":
            return "#526074";
          default:
            return "#BE2142";
        }
      };

      if (radiusCircleKm && radiusCircleKm > 0) {
        L.circle([center.lat, center.lng], {
          radius: radiusCircleKm * 1000,
          color: "#BE2142",
          fillColor: "#BE2142",
          fillOpacity: 0.05,
          weight: 1.5,
          dashArray: "6 6",
        }).addTo(group);
      }

      if (showOriginMarker) {
        const originIcon = L.divIcon({
          className: "bc-origin-pin",
          html: `<div style="width:16px;height:16px;border-radius:999px;background:#19283E;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(25,40,62,0.45);"></div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
        L.marker([center.lat, center.lng], { icon: originIcon })
          .addTo(group)
          .bindPopup(
            `<div style="font-family:inherit;font-size:13px;"><strong>Search location</strong><br/>${center.lat.toFixed(
              4
            )}, ${center.lng.toFixed(4)}</div>`
          );
      }

      for (const m of markers) {
        const icon = L.divIcon({
          className: "bc-custom-pin",
          html: `<div style="width:18px;height:18px;border-radius:999px;background:${toneColor(
            m.tone
          )};border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(25,40,62,0.35);"></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });
        const marker = L.marker([m.lat, m.lng], { icon }).addTo(group);
        const safeTitle = m.title.replace(/</g, "&lt;");
        const safeSub = (m.subtitle ?? "").replace(/</g, "&lt;");
        const safeBadge = (m.badge ?? "").replace(/</g, "&lt;");
        marker.bindPopup(
          `<div style="font-family:inherit;min-width:160px;">
            <div style="font-weight:700;color:#19283E;font-size:14px;">${safeTitle}</div>
            ${safeSub ? `<div style="color:#526074;font-size:12px;margin-top:2px;">${safeSub}</div>` : ""}
            ${safeBadge ? `<div style="margin-top:6px;font-weight:600;color:#BE2142;font-size:12px;">${safeBadge}</div>` : ""}
          </div>`
        );
        if (onSelectMarker) {
          marker.on("click", () => onSelectMarker(m.id));
        }
      }

      if (pickerMode && selectedPin) {
        const pinIcon = L.divIcon({
          className: "bc-selected-pin",
          html: `<div style="width:22px;height:22px;border-radius:999px;background:#BE2142;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(190,33,66,0.45);"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        L.marker([selectedPin.lat, selectedPin.lng], { icon: pinIcon })
          .addTo(group)
          .bindPopup("Selected location pin");
      }
    }
    sync();
    return () => {
      active = false;
    };
  }, [
    center,
    markers,
    pickerMode,
    selectedPin,
    radiusCircleKm,
    onSelectMarker,
    showOriginMarker,
    autoZoomToRadius,
  ]);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className={`${heightClass} w-full overflow-hidden rounded-2xl border border-[#E5E0D8] bg-[#EFECE6]`}
        aria-label={
          ariaLabel ??
          (pickerMode
            ? "Interactive OpenStreetMap to confirm hospital location pin"
            : "Interactive OpenStreetMap showing nearby blood banks and hospitals")
        }
      />
      {tileError && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl bg-[#FDF2DC] px-3.5 py-2.5 text-[13px] text-[#734809]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D99A36]" />
          <span>
            Map tiles could not load from OpenStreetMap right now. You can still
            use the accessible list below
            {pickerMode ? " or enter coordinates / locality directly." : "."}
          </span>
        </div>
      )}
      {pickerMode && selectedPin && (
        <p className="flex items-center gap-1.5 text-[13px] text-[#526074]">
          <MapPin className="h-4 w-4 text-[#BE2142]" aria-hidden="true" />
          <span>
            Pin selected: {selectedPin.lat.toFixed(4)}, {selectedPin.lng.toFixed(4)}{" "}
            (click anywhere on the map to adjust)
          </span>
        </p>
      )}
    </div>
  );
}
