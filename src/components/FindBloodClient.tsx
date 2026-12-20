"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  LocateFixed,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  AlertCircle,
} from "lucide-react";
import {
  BLOOD_GROUPS,
  MANDYA_CENTER,
  MANDYA_LOCALITIES,
  formatBloodGroup,
} from "@/lib/domain/blood";
import type { GeoPoint, PublicStockResult } from "@/lib/types";
import { MandyaMap, type MapMarkerItem } from "./MandyaMap";
import { StatusBadge, stockFreshnessToBadge } from "./StatusBadge";
import { formatDateTime, formatRelativeTime } from "@/lib/format";

export function FindBloodClient({
  initialGroup = "",
  initialResults = [],
}: {
  initialGroup?: string;
  initialResults?: PublicStockResult[];
}) {
  const [group, setGroup] = useState(initialGroup);
  const [locality, setLocality] = useState("Mandya City");
  const [origin, setOrigin] = useState<GeoPoint>(MANDYA_CENTER);
  const [results, setResults] = useState<PublicStockResult[]>(initialResults);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locMessage, setLocMessage] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(true);
  const [queriedAt, setQueriedAt] = useState<string | null>(null);

  const search = useCallback(
    async (opts?: { nextGroup?: string; nextOrigin?: GeoPoint; nextLocality?: string }) => {
      const g = opts?.nextGroup ?? group;
      const o = opts?.nextOrigin ?? origin;
      const loc = opts?.nextLocality ?? locality;

      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (g) params.set("group", g);
        params.set("lat", String(o.lat));
        params.set("lng", String(o.lng));
        if (loc) params.set("locality", loc);

        const res = await fetch(`/api/stock/public?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error("Could not reach the stock service right now.");
        }
        const data = (await res.json()) as {
          results: PublicStockResult[];
          queriedAt: string;
        };
        setResults(data.results);
        setQueriedAt(data.queriedAt);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load stock records. Check your connection and retry."
        );
      } finally {
        setLoading(false);
      }
    },
    [group, locality, origin]
  );

  function handleLocalityChange(val: string) {
    setLocality(val);
    const match = MANDYA_LOCALITIES.find((l) => l.name === val);
    if (match) {
      const next = { lat: match.lat, lng: match.lng };
      setOrigin(next);
      search({ nextOrigin: next, nextLocality: val });
    }
  }

  function handleUseDeviceLocation() {
    setLocMessage(null);
    if (!("geolocation" in navigator)) {
      setLocMessage(
        "Device location is not available on this browser. Choose a locality from the list instead."
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setOrigin(next);
        setLocality("");
        setLocMessage(
          `Centered near your device location (${next.lat.toFixed(3)}, ${next.lng.toFixed(3)}).`
        );
        search({ nextOrigin: next, nextLocality: "" });
      },
      () => {
        setLocMessage(
          "Location access was declined. Keeping search centered on Mandya — use the locality list anytime."
        );
      },
      { timeout: 8000 }
    );
  }

  // Group results by institution for clean map pins
  const markers: MapMarkerItem[] = useMemo(() => {
    const byInst = new Map<string, PublicStockResult[]>();
    for (const r of results) {
      const arr = byInst.get(r.institutionId) ?? [];
      arr.push(r);
      byInst.set(r.institutionId, arr);
    }
    return Array.from(byInst.values()).map((items) => {
      const first = items[0]!;
      const hasFresh = items.some((i) => i.freshnessState === "available");
      const hasOutdated = items.some((i) => i.freshnessState === "outdated");
      const badgeText = group
        ? `${formatBloodGroup(first.bloodGroup)}: ${
            first.freshnessState === "unreported"
              ? "Unreported"
              : `${first.availableUnits ?? 0} unit(s) (${first.freshnessState})`
          }`
        : `${items.filter((i) => i.freshnessState === "available").length} group(s) reported fresh`;
      return {
        id: first.institutionId,
        title: first.institutionName,
        subtitle: `${first.locality} • ${first.distanceKm} km`,
        badge: badgeText,
        lat: first.location.lat,
        lng: first.location.lng,
        tone: hasFresh ? "verified" : hasOutdated ? "pending" : "unavailable",
      };
    });
  }, [results, group]);

  return (
    <div className="space-y-6">
      {/* Emergency notice */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#751D29] px-5 py-3.5 text-white">
        <p className="flex items-center gap-2 text-[14px] font-medium">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Need urgent care? Contact your hospital directly. Reported stock can
            change quickly — always call before travelling.
          </span>
        </p>
        <Link
          href="/dashboard/patient"
          className="rounded-lg bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#751D29] hover:bg-[#F7F5F2]"
        >
          Create a tracked request
        </Link>
      </div>

      {/* Filters */}
      <div className="bc-card p-5 md:p-6">
        <div className="grid gap-4 md:grid-cols-[1fr_1.2fr_auto]">
          <div>
            <label
              htmlFor="blood-group-select"
              className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
            >
              Blood group
            </label>
            <select
              id="blood-group-select"
              value={group}
              onChange={(e) => {
                setGroup(e.target.value);
                search({ nextGroup: e.target.value });
              }}
              className="bc-input"
            >
              <option value="">All 8 blood groups</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {formatBloodGroup(bg)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="locality-select"
              className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
            >
              Locality in Mandya district
            </label>
            <select
              id="locality-select"
              value={locality}
              onChange={(e) => handleLocalityChange(e.target.value)}
              className="bc-input"
            >
              <option value="">Mandya Centre (default)</option>
              {MANDYA_LOCALITIES.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.name} ({l.labelKn})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col justify-end gap-2 sm:flex-row md:items-end">
            <button
              type="button"
              onClick={handleUseDeviceLocation}
              className="bc-btn-neutral"
            >
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              Use GPS
            </button>
            <button
              type="button"
              onClick={() => search()}
              disabled={loading}
              className="bc-btn-primary"
            >
              {loading ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              {loading ? "Checking..." : "Search"}
            </button>
          </div>
        </div>

        {/* Blood group quick chips */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setGroup("");
              search({ nextGroup: "" });
            }}
            className={`min-h-[38px] rounded-full border px-3.5 text-[13px] font-semibold transition-colors ${
              group === ""
                ? "border-[#BE2142] bg-[#BE2142] text-white"
                : "border-[#D0C9BE] bg-white text-[#19283E] hover:border-[#BE2142]"
            }`}
          >
            All groups
          </button>
          {BLOOD_GROUPS.map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => {
                setGroup(bg);
                search({ nextGroup: bg });
              }}
              className={`min-h-[38px] rounded-full border px-3.5 text-[13px] font-semibold transition-colors ${
                group === bg
                  ? "border-[#BE2142] bg-[#BE2142] text-white"
                  : "border-[#D0C9BE] bg-white text-[#19283E] hover:border-[#BE2142]"
              }`}
            >
              {formatBloodGroup(bg)}
            </button>
          ))}
        </div>

        {locMessage && (
          <p className="mt-3 text-[13px] text-[#526074]" role="status">
            {locMessage}
          </p>
        )}
      </div>

      {/* Map toggle + view */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] text-[#526074]">
          Showing {results.length} stock record{results.length === 1 ? "" : "s"}
          {queriedAt ? ` • Checked ${formatRelativeTime(queriedAt)}` : ""}
        </p>
        <button
          type="button"
          onClick={() => setShowMap((v) => !v)}
          className="text-[14px] font-semibold text-[#BE2142] hover:underline"
        >
          {showMap ? "Hide map (list only)" : "Show map"}
        </button>
      </div>

      {showMap && (
        <div className="bc-card p-3">
          <MandyaMap center={origin} zoom={12} markers={markers} />
        </div>
      )}

      {/* Error / retry */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5B8C0] bg-[#FCF6F5] p-4 text-[14px] text-[#751D29]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => search()}
            className="bc-btn-secondary !min-h-[40px] !text-[13px]"
          >
            Retry search
          </button>
        </div>
      )}

      {/* Accessible results list (always shown even if map fails) */}
      {results.length === 0 ? (
        <div className="bc-card p-8 text-center">
          <p className="text-[17px] font-semibold text-[#19283E]">
            No matching reported stock entries found.
          </p>
          <p className="mt-1.5 text-[15px] text-[#526074]">
            Try selecting another blood group or locality, or sign in to create
            a tracked donor request.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {results.map((item) => {
            const badge = stockFreshnessToBadge(item.freshnessState);
            return (
              <article
                key={`${item.institutionId}_${item.bloodGroup}`}
                className="bc-card flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[18px] font-bold text-[#19283E]">
                        {item.institutionName}
                      </h2>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-[#526074]">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {item.locality} • {item.distanceKm} km away
                        </span>
                      </p>
                    </div>
                    <div className="flex h-12 min-w-[54px] items-center justify-center rounded-xl bg-[#FAE8EC] px-2.5 text-[18px] font-extrabold text-[#BE2142]">
                      {formatBloodGroup(item.bloodGroup)}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <StatusBadge variant={badge.variant} label={badge.label} />
                    <span className="rounded-full bg-[#F0EDE8] px-3 py-1 text-[12px] font-semibold text-[#526074]">
                      {item.type === "blood_bank" ? "Blood bank" : "Hospital"}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#F7F5F2] p-3 text-center">
                    <div>
                      <p className="text-[11px] font-medium uppercase text-[#526074]">
                        Available
                      </p>
                      <p className="text-[18px] font-bold text-[#19283E]">
                        {item.availableUnits === null ? "—" : item.availableUnits}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase text-[#526074]">
                        Reserved
                      </p>
                      <p className="text-[18px] font-bold text-[#19283E]">
                        {item.reservedUnits}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase text-[#526074]">
                        Issued
                      </p>
                      <p className="text-[18px] font-bold text-[#19283E]">
                        {item.issuedUnits}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0EDE8] pt-3 text-[13px] text-[#526074]">
                  <span
                    className="flex items-center gap-1.5"
                    title={
                      item.lastUpdatedAt
                        ? formatDateTime(item.lastUpdatedAt)
                        : "Unreported"
                    }
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {item.lastUpdatedAt
                      ? `Updated ${formatRelativeTime(item.lastUpdatedAt)}`
                      : "Not reported yet"}
                  </span>
                  <a
                    href={`tel:${item.contactPhone.replace(/\s+/g, "")}`}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#19283E] hover:text-[#BE2142]"
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.contactPhone}
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
