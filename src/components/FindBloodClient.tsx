"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Clock,
  ExternalLink,
  Heart,
  Info,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  BLOOD_GROUPS,
  EXPANDING_RADIUS_STEPS,
  KARNATAKA_DISTRICTS,
  MANDYA_CENTER,
  MANDYA_LOCALITIES,
  findDistrictByName,
  formatBloodGroup,
  getNextExpandingRadius,
  haversineKm,
  isWithinKarnataka,
  resolveDistrictForPlace,
} from "@/lib/domain/blood";
import type { GeoPoint, PublicStockResult } from "@/lib/types";
import { MandyaMap, type MapMarkerItem } from "./MandyaMap";
import { StatusBadge, stockFreshnessToBadge } from "./StatusBadge";
import { formatDateTime, formatRelativeTime } from "@/lib/format";

interface NearestCentreInfo {
  institutionId: string;
  institutionName: string;
  distanceKm: number;
  locality: string;
  district?: string;
}

interface DistrictSummaryEntry {
  district: string;
  state?: string;
  centresInRange: number;
  totalVerified: number;
  closestDistanceKm: number;
}

interface StateSummaryEntry {
  state: string;
  totalListed: number;
  mappedInRange: number;
  closestDistanceKm: number | null;
}

interface UnmappedCentreItem {
  institutionId: string;
  institutionName: string;
  type: "hospital" | "blood_bank";
  state: string;
  district: string;
  city: string;
  address: string;
  pincode?: string;
  contactPhone: string;
  helpline?: string;
  email?: string;
  website?: string;
  categoryLabel?: string;
  hours?: string;
  dataSource: "ogd_sep_2015";
  locationPrecision: "none";
}

interface CentreGroup {
  institutionId: string;
  institutionName: string;
  type: "hospital" | "blood_bank";
  address: string;
  locality: string;
  district: string;
  state: string;
  contactPhone: string;
  helpline?: string;
  email?: string;
  website?: string;
  categoryLabel?: string;
  hours?: string;
  location: GeoPoint;
  distanceKm: number;
  dataSource: "demo" | "partner" | "ogd_sep_2015";
  locationPrecision: "source" | "district_approx" | "none";
  allGroupsSummary?: boolean;
  rows: PublicStockResult[];
}

export function FindBloodClient({
  initialGroup = "",
  initialState = "",
  initialDistrict = "",
  initialRadiusKm = 25,
  initialOrigin = MANDYA_CENTER,
  initialResults = [],
  initialCentresInRangeTotal,
  initialTotalVerifiedCentres = 0,
  initialTotalDirectoryCentres,
  initialNearestOutside = null,
  initialNextOutside = null,
  initialDistrictBreakdown = [],
  initialStateBreakdown = [],
  initialUnmappedCount = 0,
  initialUnmappedCentres = [],
  statesCatalog = [],
  historicSourceMeta = null,
  initialDonorCount = 0,
  actionHref = "/login?next=/find-blood",
  actionLabel = "Sign in to request blood",
  isDemoMode = false,
}: {
  initialGroup?: string;
  initialState?: string;
  initialDistrict?: string;
  initialRadiusKm?: number;
  initialOrigin?: GeoPoint;
  initialResults?: PublicStockResult[];
  initialCentresInRangeTotal?: number;
  initialTotalVerifiedCentres?: number;
  initialTotalDirectoryCentres?: number;
  initialNearestOutside?: NearestCentreInfo | null;
  initialNextOutside?: NearestCentreInfo | null;
  initialDistrictBreakdown?: DistrictSummaryEntry[];
  initialStateBreakdown?: StateSummaryEntry[];
  initialUnmappedCount?: number;
  initialUnmappedCentres?: UnmappedCentreItem[];
  statesCatalog?: Array<{ name: string; count: number }>;
  historicSourceMeta?: {
    name: string;
    snapshotDate: string;
    retainedCount: number;
    statesCount: number;
  } | null;
  initialDonorCount?: number;
  actionHref?: string;
  actionLabel?: string;
  isDemoMode?: boolean;
}) {
  const [group, setGroup] = useState(initialGroup);
  const [stateFilter, setStateFilter] = useState(initialState);
  const [district, setDistrict] = useState(initialDistrict);
  const [radiusKm, setRadiusKm] = useState<number>(initialRadiusKm);
  const [latInput, setLatInput] = useState<string>(String(initialOrigin.lat));
  const [lngInput, setLngInput] = useState<string>(String(initialOrigin.lng));
  const [selectedPlace, setSelectedPlace] = useState<string>(() => {
    if (initialState && initialState !== "Karnataka") return "";
    if (initialDistrict) return initialDistrict;
    const match = MANDYA_LOCALITIES.find(
      (p) =>
        Math.abs(p.lat - initialOrigin.lat) < 0.0002 &&
        Math.abs(p.lng - initialOrigin.lng) < 0.0002
    );
    if (match) return match.name;
    const distMatch = KARNATAKA_DISTRICTS.find(
      (d) =>
        Math.abs(d.lat - initialOrigin.lat) < 0.0002 &&
        Math.abs(d.lng - initialOrigin.lng) < 0.0002
    );
    return distMatch?.name ?? "";
  });

  // Applied search state drives the map, radius circle, and result headings
  const [appliedOrigin, setAppliedOrigin] = useState<GeoPoint>(initialOrigin);
  const [appliedRadiusKm, setAppliedRadiusKm] = useState<number>(initialRadiusKm);
  const [appliedGroup, setAppliedGroup] = useState<string>(initialGroup);
  const [appliedState, setAppliedState] = useState<string>(initialState);
  const [appliedDistrict, setAppliedDistrict] = useState<string>(initialDistrict);
  const [results, setResults] = useState<PublicStockResult[]>(initialResults);
  const [centresInRangeTotal, setCentresInRangeTotal] = useState<number>(
    initialCentresInRangeTotal ??
      new Set(initialResults.map((r) => r.institutionId)).size
  );
  const [totalVerifiedCentres, setTotalVerifiedCentres] = useState<number>(
    initialTotalVerifiedCentres
  );
  const [totalDirectoryCentres, setTotalDirectoryCentres] = useState<number>(
    initialTotalDirectoryCentres ?? initialTotalVerifiedCentres
  );
  const [nearestOutside, setNearestOutside] = useState<NearestCentreInfo | null>(
    initialNearestOutside
  );
  const [nextOutside, setNextOutside] = useState<NearestCentreInfo | null>(
    initialNextOutside
  );
  const [districtBreakdown, setDistrictBreakdown] = useState<
    DistrictSummaryEntry[]
  >(initialDistrictBreakdown);
  const [stateBreakdown, setStateBreakdown] = useState<StateSummaryEntry[]>(
    initialStateBreakdown
  );
  const [unmappedCount, setUnmappedCount] = useState<number>(initialUnmappedCount);
  const [unmappedCentres, setUnmappedCentres] = useState<UnmappedCentreItem[]>(
    initialUnmappedCentres
  );
  const [donorCount, setDonorCount] = useState<number>(initialDonorCount);
  const [highlightedCentreId, setHighlightedCentreId] = useState<string | null>(
    null
  );
  const [inKarnataka, setInKarnataka] = useState<boolean>(
    isWithinKarnataka(initialOrigin)
  );

  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locMessage, setLocMessage] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(true);
  const [showAllDistricts, setShowAllDistricts] = useState(false);
  const [showAllStates, setShowAllStates] = useState(false);
  const [queriedAt, setQueriedAt] = useState<string | null>(null);

  const executeSearch = useCallback(
    async (params: {
      nextGroup: string;
      nextState: string;
      nextDistrict: string;
      nextRadiusKm: number;
      nextLat?: number;
      nextLng?: number;
      useStateDefaultCenter?: boolean;
    }) => {
      if (!params.useStateDefaultCenter) {
        if (
          params.nextLat === undefined ||
          params.nextLng === undefined ||
          !Number.isFinite(params.nextLat) ||
          !Number.isFinite(params.nextLng) ||
          Math.abs(params.nextLat) > 90 ||
          Math.abs(params.nextLng) > 180
        ) {
          setError("Enter valid latitude (−90 to 90) and longitude (−180 to 180).");
          return;
        }
      }
      if (!Number.isFinite(params.nextRadiusKm) || params.nextRadiusKm <= 0) {
        setError("Choose a valid positive search radius in kilometres.");
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (params.nextGroup) qs.set("group", params.nextGroup);
        if (params.nextState) qs.set("state", params.nextState);
        if (params.nextDistrict) qs.set("district", params.nextDistrict);
        if (
          !params.useStateDefaultCenter &&
          params.nextLat !== undefined &&
          params.nextLng !== undefined
        ) {
          qs.set("lat", String(params.nextLat));
          qs.set("lng", String(params.nextLng));
        }
        qs.set("maxKm", String(params.nextRadiusKm));
        qs.set("sort", "distance");

        const res = await fetch(`/api/stock/public?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          error?: string;
          origin?: GeoPoint;
          results?: PublicStockResult[];
          queriedAt?: string;
          inKarnataka?: boolean;
          state?: string | null;
          district?: string | null;
          centresInRange?: number;
          totalVerifiedCentres?: number;
          totalDirectoryCentres?: number;
          nearestOutsideRadius?: NearestCentreInfo | null;
          nextOutsideRadius?: NearestCentreInfo | null;
          districtBreakdown?: DistrictSummaryEntry[];
          stateBreakdown?: StateSummaryEntry[];
          unmappedCount?: number;
          unmappedCentres?: UnmappedCentreItem[];
          donorSummary?: { availableCount: number };
        };
        if (!res.ok || !data.results) {
          throw new Error(
            data.error ?? "Could not reach the stock service right now."
          );
        }

        const resolvedOrigin =
          data.origin ??
          (params.nextLat !== undefined && params.nextLng !== undefined
            ? { lat: params.nextLat, lng: params.nextLng }
            : MANDYA_CENTER);

        setResults(data.results);
        setAppliedOrigin(resolvedOrigin);
        setLatInput(String(resolvedOrigin.lat));
        setLngInput(String(resolvedOrigin.lng));
        setAppliedRadiusKm(params.nextRadiusKm);
        setAppliedGroup(params.nextGroup);
        setAppliedState(data.state ?? params.nextState);
        setAppliedDistrict(data.district ?? params.nextDistrict);
        setInKarnataka(
          typeof data.inKarnataka === "boolean"
            ? data.inKarnataka
            : isWithinKarnataka(resolvedOrigin)
        );
        setCentresInRangeTotal(
          data.centresInRange ??
            new Set(data.results.map((r) => r.institutionId)).size
        );
        setTotalVerifiedCentres(data.totalVerifiedCentres ?? 0);
        setTotalDirectoryCentres(
          data.totalDirectoryCentres ?? data.totalVerifiedCentres ?? 0
        );
        setNearestOutside(data.nearestOutsideRadius ?? null);
        setNextOutside(data.nextOutsideRadius ?? null);
        setDistrictBreakdown(data.districtBreakdown ?? []);
        setStateBreakdown(data.stateBreakdown ?? []);
        setUnmappedCount(data.unmappedCount ?? 0);
        setUnmappedCentres(data.unmappedCentres ?? []);
        setDonorCount(data.donorSummary?.availableCount ?? 0);
        setHighlightedCentreId(null);
        setQueriedAt(data.queriedAt ?? null);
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
    []
  );

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    executeSearch({
      nextGroup: group,
      nextState: stateFilter,
      nextDistrict: district,
      nextRadiusKm: radiusKm,
      nextLat: Number(latInput),
      nextLng: Number(lngInput),
    });
  }

  function handleStateSelect(nextState: string) {
    setStateFilter(nextState);
    setDistrict("");
    setSelectedPlace("");
    setLocMessage(null);
    if (!nextState) {
      executeSearch({
        nextGroup: group,
        nextState: "",
        nextDistrict: "",
        nextRadiusKm: radiusKm,
        nextLat: Number(latInput),
        nextLng: Number(lngInput),
      });
      return;
    }
    const widenedRadius = Math.max(radiusKm, 250);
    setRadiusKm(widenedRadius);
    executeSearch({
      nextGroup: group,
      nextState,
      nextDistrict: "",
      nextRadiusKm: widenedRadius,
      useStateDefaultCenter: true,
    });
  }

  function handlePlaceSelect(val: string) {
    setSelectedPlace(val);
    setLocMessage(null);
    if (!val) {
      setDistrict("");
      return;
    }
    const locMatch = MANDYA_LOCALITIES.find((p) => p.name === val);
    if (locMatch) {
      setStateFilter("Karnataka");
      setDistrict("Mandya");
      setLatInput(String(locMatch.lat));
      setLngInput(String(locMatch.lng));
      executeSearch({
        nextGroup: group,
        nextState: "Karnataka",
        nextDistrict: "Mandya",
        nextRadiusKm: radiusKm,
        nextLat: locMatch.lat,
        nextLng: locMatch.lng,
      });
      return;
    }
    const distMatch = findDistrictByName(val);
    if (distMatch) {
      setStateFilter("Karnataka");
      setDistrict(distMatch.name);
      setLatInput(String(distMatch.lat));
      setLngInput(String(distMatch.lng));
      executeSearch({
        nextGroup: group,
        nextState: "Karnataka",
        nextDistrict: distMatch.name,
        nextRadiusKm: radiusKm,
        nextLat: distMatch.lat,
        nextLng: distMatch.lng,
      });
    }
  }

  function handleUseMyLocation() {
    setLocMessage(null);
    setError(null);
    if (!("geolocation" in navigator)) {
      setLocMessage(
        "Device location is not available in this browser. Pick a state/district or enter coordinates manually."
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(5));
        const nextLng = Number(pos.coords.longitude.toFixed(5));
        setLatInput(String(nextLat));
        setLngInput(String(nextLng));
        setStateFilter("");
        setSelectedPlace("");
        setDistrict("");
        setLocMessage(
          `Using your device location (${nextLat.toFixed(4)}, ${nextLng.toFixed(4)}) across all listed states.`
        );
        setLocating(false);
        executeSearch({
          nextGroup: group,
          nextState: "",
          nextDistrict: "",
          nextRadiusKm: radiusKm,
          nextLat,
          nextLng,
        });
      },
      () => {
        setLocating(false);
        setLocMessage(
          "Location unavailable or permission declined. Edit the coordinates manually or choose a state/district."
        );
      },
      { timeout: 8000 }
    );
  }

  function handleExpandRadius(nextKm: number, clearDistrict = false, clearState = false) {
    const rounded = Math.ceil(nextKm);
    const nextStateVal = clearState ? "" : appliedState;
    const nextDistrictVal = clearDistrict || clearState ? "" : appliedDistrict;
    setRadiusKm(rounded);
    setGroup(appliedGroup);
    setStateFilter(nextStateVal);
    setDistrict(nextDistrictVal);
    if (clearDistrict || clearState) setSelectedPlace("");
    setLatInput(String(appliedOrigin.lat));
    setLngInput(String(appliedOrigin.lng));
    executeSearch({
      nextGroup: appliedGroup,
      nextState: nextStateVal,
      nextDistrict: nextDistrictVal,
      nextRadiusKm: rounded,
      nextLat: appliedOrigin.lat,
      nextLng: appliedOrigin.lng,
    });
  }

  function handleDistrictFilterClick(targetDistrict: string) {
    const targetState = appliedState || "Karnataka";
    setDistrict(targetDistrict);
    setGroup(appliedGroup);
    if (!targetDistrict) {
      setSelectedPlace("");
      executeSearch({
        nextGroup: appliedGroup,
        nextState: appliedState,
        nextDistrict: "",
        nextRadiusKm: appliedRadiusKm,
        nextLat: appliedOrigin.lat,
        nextLng: appliedOrigin.lng,
      });
      return;
    }
    const distInfo =
      targetState === "Karnataka" ? findDistrictByName(targetDistrict) : null;
    const nextLat = distInfo ? distInfo.lat : appliedOrigin.lat;
    const nextLng = distInfo ? distInfo.lng : appliedOrigin.lng;
    setSelectedPlace(distInfo?.name ?? "");
    if (distInfo) {
      setStateFilter("Karnataka");
      setLatInput(String(nextLat));
      setLngInput(String(nextLng));
    }
    executeSearch({
      nextGroup: appliedGroup,
      nextState: distInfo ? "Karnataka" : appliedState,
      nextDistrict: targetDistrict,
      nextRadiusKm: appliedRadiusKm,
      nextLat,
      nextLng,
    });
  }

  function jumpToCentre(institutionId: string) {
    setHighlightedCentreId(institutionId);
    const el = document.getElementById(`centre-${institutionId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
    }
  }

  // Group stock rows strictly by centre, sorted closest -> next closest
  const centres: CentreGroup[] = useMemo(() => {
    const map = new Map<string, CentreGroup>();
    for (const r of results) {
      let existing = map.get(r.institutionId);
      if (!existing) {
        existing = {
          institutionId: r.institutionId,
          institutionName: r.institutionName,
          type: r.type,
          address: r.address,
          locality: r.locality,
          district: r.district ?? resolveDistrictForPlace(r.city ?? "", r.locality),
          state: r.state ?? "Karnataka",
          contactPhone: r.contactPhone,
          helpline: r.helpline,
          email: r.email,
          website: r.website,
          categoryLabel: r.categoryLabel,
          hours: r.hours,
          location: r.location,
          distanceKm: r.distanceKm,
          dataSource: r.dataSource ?? (r.verified ? "partner" : "ogd_sep_2015"),
          locationPrecision: r.locationPrecision ?? "source",
          allGroupsSummary: r.allGroupsSummary,
          rows: [],
        };
        map.set(r.institutionId, existing);
      }
      existing.rows.push(r);
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return a.institutionName.localeCompare(b.institutionName);
    });
  }, [results]);

  const markers: MapMarkerItem[] = useMemo(() => {
    return centres.map((c) => {
      const isHistoric = c.dataSource === "ogd_sep_2015";
      const hasFresh = c.rows.some((i) => i.freshnessState === "available");
      const hasOutdated = c.rows.some((i) => i.freshnessState === "outdated");
      const badgeText = isHistoric
        ? `Sep 2015 dir. • stock unreported${
            c.locationPrecision === "district_approx" ? " (approx. pin)" : ""
          }`
        : appliedGroup
          ? (() => {
              const row = c.rows[0];
              if (!row) return `${c.distanceKm.toFixed(1)} km`;
              return `${formatBloodGroup(row.bloodGroup)}: ${
                row.freshnessState === "unreported"
                  ? "Unreported"
                  : `${row.availableUnits ?? 0} unit(s)`
              }`;
            })()
          : `${c.rows.filter((i) => i.freshnessState === "available").length} group(s) reported fresh`;
      return {
        id: c.institutionId,
        title: c.institutionName,
        subtitle: `${c.district}, ${c.state} • ${c.distanceKm.toFixed(1)} km`,
        badge: badgeText,
        lat: c.location.lat,
        lng: c.location.lng,
        tone: hasFresh ? "verified" : hasOutdated ? "pending" : "unavailable",
      };
    });
  }, [centres, appliedGroup]);

  const isExpandedRadius = !EXPANDING_RADIUS_STEPS.includes(
    radiusKm as (typeof EXPANDING_RADIUS_STEPS)[number]
  );

  const nextStandardRadius = getNextExpandingRadius(appliedRadiusKm);

  const allDistrictCoverage = useMemo(() => {
    const byName = new Map(
      districtBreakdown.map((d) => [d.district.toLowerCase(), d])
    );
    return KARNATAKA_DISTRICTS.map((d) => {
      const info = byName.get(d.name.toLowerCase());
      return {
        name: d.name,
        hq: d.hq,
        labelKn: d.labelKn,
        distanceKm: info ? info.closestDistanceKm : haversineKm(appliedOrigin, { lat: d.lat, lng: d.lng }),
        centresInRange: info?.centresInRange ?? 0,
        totalVerified: info?.totalVerified ?? 0,
      };
    }).sort((a, b) => a.distanceKm - b.distanceKm);
  }, [districtBreakdown, appliedOrigin]);

  const districtsWithCentresCount = allDistrictCoverage.filter(
    (d) => d.totalVerified > 0
  ).length;
  const districtsWithoutCentresCount =
    allDistrictCoverage.length - districtsWithCentresCount;

  return (
    <div className="space-y-6">
      {/* Header row matching BloodConnect.html preview */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-[32px] font-extrabold leading-[1.18] tracking-[-0.025em] text-[#19283E] md:text-[40px]">
            Find blood
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[16px] text-[#526074]">
            <span>Call the hospital directly for emergencies.</span>
            <a
              href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#BE2142] hover:underline"
            >
              Check official e-RaktKosh portal
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </p>
        </div>

        <Link href={actionHref} className="bc-btn-primary shrink-0">
          {actionLabel}
        </Link>
      </div>

      {/* Emergency guidance banner */}
      <div className="flex items-start gap-2.5 rounded-2xl bg-[#751D29] px-5 py-3.5 text-[14px] font-medium text-white">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Need urgent care? Contact your hospital directly. Reported stock can
          change quickly — always confirm with the blood centre before
          travelling.
          {isDemoMode
            ? " This preview currently displays simulated demo records, not live hospital availability."
            : ""}
        </span>
      </div>

      {/* Split Panel: Search Form (left) + OpenStreetMap (right) */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="bc-card-elevated bg-white p-5 sm:p-7">
          <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
            {/* Row 1: Blood group + Radius (km) */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="find-blood-group"
                  className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
                >
                  Blood group
                </label>
                <select
                  id="find-blood-group"
                  name="group"
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  className="bc-input"
                >
                  <option value="">All groups</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {formatBloodGroup(bg)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="find-radius-km"
                  className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
                >
                  Radius (km)
                </label>
                <select
                  id="find-radius-km"
                  name="radius"
                  value={String(radiusKm)}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="bc-input"
                >
                  {EXPANDING_RADIUS_STEPS.map((km) => (
                    <option key={km} value={String(km)}>
                      {km === 600 ? "600 km (all Karnataka)" : `${km} km`}
                    </option>
                  ))}
                  {isExpandedRadius && (
                    <option value={String(radiusKm)}>
                      {radiusKm} km (expanded)
                    </option>
                  )}
                </select>
              </div>
            </div>

            {/* State / UT (all 36) */}
            {statesCatalog.length > 0 && (
              <div>
                <label
                  htmlFor="find-state"
                  className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
                >
                  State / UT ({statesCatalog.length}){" "}
                  <span className="font-normal text-[#526074]">(optional)</span>
                </label>
                <select
                  id="find-state"
                  name="state"
                  value={stateFilter}
                  onChange={(e) => handleStateSelect(e.target.value)}
                  className="bc-input"
                >
                  <option value="">
                    All states &amp; UTs ({totalDirectoryCentres} listed)
                  </option>
                  {statesCatalog.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({s.count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* District-wise selector */}
            {!stateFilter || stateFilter === "Karnataka" ? (
              <div>
                <label
                  htmlFor="find-place"
                  className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
                >
                  Karnataka district (31) or locality{" "}
                  <span className="font-normal text-[#526074]">(optional)</span>
                </label>
                <select
                  id="find-place"
                  value={selectedPlace}
                  onChange={(e) => handlePlaceSelect(e.target.value)}
                  className="bc-input"
                >
                  <option value="">All districts (expand by radius)</option>
                  <optgroup label="All 31 Karnataka districts">
                    {KARNATAKA_DISTRICTS.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.hq !== d.name ? `${d.name} (${d.hq})` : d.name} · {d.labelKn}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Mandya district localities">
                    {MANDYA_LOCALITIES.map((l) => (
                      <option key={l.name} value={l.name}>
                        {l.name} ({l.labelKn})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="find-district-text"
                  className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
                >
                  District in {stateFilter}{" "}
                  <span className="font-normal text-[#526074]">(optional)</span>
                </label>
                <input
                  id="find-district-text"
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Leave blank for all districts in state"
                  className="bc-input"
                />
              </div>
            )}

            {/* Row 2: Editable Latitude & Longitude */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="find-lat"
                  className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
                >
                  Latitude
                </label>
                <input
                  id="find-lat"
                  name="lat"
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  required
                  value={latInput}
                  onChange={(e) => {
                    setLatInput(e.target.value);
                    setSelectedPlace("");
                    setDistrict("");
                  }}
                  className="bc-input"
                  placeholder="12.5218"
                />
              </div>

              <div>
                <label
                  htmlFor="find-lng"
                  className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
                >
                  Longitude
                </label>
                <input
                  id="find-lng"
                  name="lng"
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  required
                  value={lngInput}
                  onChange={(e) => {
                    setLngInput(e.target.value);
                    setSelectedPlace("");
                    setDistrict("");
                  }}
                  className="bc-input"
                  placeholder="76.8951"
                />
              </div>
            </div>

            {/* Use my location button */}
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="bc-btn-neutral w-full sm:w-auto"
            >
              <MapPin className="h-4 w-4 text-[#BE2142]" aria-hidden="true" />
              {locating ? "Finding location…" : "Use my location"}
            </button>

            <p className="text-[14px] text-[#526074]">
              Defaults to central Mandya. Choose any Karnataka city, edit the
              coordinates, or use your device location with permission.
            </p>

            {locMessage && (
              <p
                role="status"
                className="rounded-xl bg-[#F7F5F2] px-3.5 py-2 text-[13px] text-[#19283E]"
              >
                {locMessage}
              </p>
            )}

            {!inKarnataka && !appliedState && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl bg-[#FDF2DC] px-3.5 py-2 text-[13px] text-[#734809]"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D99A36]" />
                <span>
                  Searching outside Karnataka using your exact coordinates across
                  all listed Indian states &amp; UTs.
                </span>
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#E5B8C0] bg-[#FCF6F5] px-3.5 py-2.5 text-[14px] font-medium text-[#751D29]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE2142]" />
                <span>{error}</span>
              </div>
            )}

            {/* Primary dark Search centres button matching preview */}
            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#19283E] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[#243754] disabled:opacity-65 cursor-pointer"
            >
              {loading ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              {loading ? "Searching centres…" : "Search centres"}
            </button>
          </form>
        </section>

        {/* Right column: Map + caption */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[13px] font-semibold text-[#526074]">
              Area map ({appliedRadiusKm} km around{" "}
              {appliedOrigin.lat.toFixed(3)}, {appliedOrigin.lng.toFixed(3)})
            </span>
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="text-[13px] font-semibold text-[#BE2142] hover:underline"
            >
              {showMap ? "Hide map (list only)" : "Show map"}
            </button>
          </div>

          {showMap ? (
            <div className="bc-card bg-white p-3">
              <MandyaMap
                center={appliedOrigin}
                markers={markers}
                heightClass="h-[340px]"
                radiusCircleKm={appliedRadiusKm}
                showOriginMarker
                autoZoomToRadius
                ariaLabel={`OpenStreetMap centred at latitude ${appliedOrigin.lat.toFixed(
                  3
                )}, longitude ${appliedOrigin.lng.toFixed(
                  3
                )} showing verified blood centres within ${appliedRadiusKm} km`}
              />
            </div>
          ) : (
            <div className="bc-card bg-white p-6 text-[14px] text-[#526074]">
              Map hidden — matching centres are shown in order of distance below.
            </div>
          )}

          <p className="px-1 text-[13px] text-[#526074]">
            Map requires internet access. No donor locations are displayed.
          </p>
        </div>
      </div>

      {/* Results Header + quick radius expand controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div>
          <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[26px]">
            {centresInRangeTotal} centre{centresInRangeTotal === 1 ? "" : "s"} in
            range
            {centres.length < centresInRangeTotal
              ? ` (showing closest ${centres.length})`
              : ""}
          </h2>
          <p className="mt-0.5 text-[14px] text-[#526074]">
            Sorted closest first within {appliedRadiusKm} km
            {appliedState ? ` in ${appliedState}` : " across all states"}
            {appliedDistrict ? ` · ${appliedDistrict} district` : ""}
            {appliedGroup
              ? ` for ${formatBloodGroup(appliedGroup as (typeof BLOOD_GROUPS)[number])}`
              : " across all blood groups"}
            {queriedAt ? ` • Checked ${formatRelativeTime(queriedAt)}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {appliedState && (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleStateSelect("")}
              className="bc-btn-secondary !min-h-[40px] !px-3.5 !text-[13px]"
            >
              All states
            </button>
          )}
          {appliedDistrict && (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDistrictFilterClick("")}
              className="bc-btn-secondary !min-h-[40px] !px-3.5 !text-[13px]"
            >
              Expand to all districts
            </button>
          )}
          {nextStandardRadius && (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleExpandRadius(nextStandardRadius)}
              className="bc-btn-secondary !min-h-[40px] !px-3.5 !text-[13px]"
            >
              Expand to {nextStandardRadius} km
            </button>
          )}
          {appliedRadiusKm >= 25 && appliedRadiusKm < 600 && (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleExpandRadius(600, true)}
              className="bc-btn-neutral !min-h-[40px] !px-3.5 !text-[13px]"
            >
              All Karnataka (600 km)
            </button>
          )}
          {isExpandedRadius && (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleExpandRadius(25)}
              className="bc-btn-neutral !min-h-[40px] !px-3.5 !text-[13px]"
            >
              Reset to 25 km
            </button>
          )}
        </div>
      </div>

      {/* Honest provenance note for historic Open Govt. Directory */}
      {historicSourceMeta ? (
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#D9E2EC] bg-[#F5F8FC] px-4 py-3 text-[13px] text-[#1E3A5F]"
        >
          <div className="flex items-start gap-2.5 max-w-3xl">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2B6CB0]" aria-hidden="true" />
            <span>
              <strong>Directory coverage ({historicSourceMeta.statesCount} States &amp; UTs):</strong>{" "}
              Showing <strong>{totalVerifiedCentres}</strong>{" "}
              {isDemoMode ? "demo pilot " : "verified partner "}centre
              {totalVerifiedCentres === 1 ? "" : "s"} plus{" "}
              <strong>{historicSourceMeta.retainedCount.toLocaleString("en-IN")}</strong>{" "}
              real listings from the uploaded{" "}
              <strong>Open Govt. Blood Bank Directory (Sep 2015)</strong>. Historic
              entries are <em>not</em> live e-RaktKosh stock — stock is always marked{" "}
              <strong>unreported</strong>. Always confirm directly before travelling.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAllStates((v) => !v)}
              className="rounded-lg border border-[#2B6CB0] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#1E3A5F] hover:bg-[#EDF4FB] cursor-pointer"
            >
              {showAllStates
                ? "Hide 36 states"
                : `Browse ${historicSourceMeta.statesCount} states`}
            </button>
            <button
              type="button"
              onClick={() => setShowAllDistricts((v) => !v)}
              className="rounded-lg border border-[#D0C9BE] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#19283E] hover:bg-[#FCFBF9] cursor-pointer"
            >
              {showAllDistricts
                ? "Hide KA districts"
                : "KA 31 districts"}
            </button>
            <a
              href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[#19283E] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#243754]"
            >
              Live e-RaktKosh
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : totalVerifiedCentres > 0 && districtsWithCentresCount <= 1 ? (
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#E8D2A3] bg-[#FDF2DC] px-4 py-3 text-[13px] text-[#734809]"
        >
          <div className="flex items-start gap-2.5 max-w-3xl">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D99A36]" aria-hidden="true" />
            <span>
              <strong>Why only {totalVerifiedCentres} centres show here:</strong>{" "}
              This database currently contains only{" "}
              <strong>{totalVerifiedCentres}</strong> verified{" "}
              {isDemoMode ? "fictional demo " : ""}centre
              {totalVerifiedCentres === 1 ? "" : "s"}.
            </span>
          </div>
        </div>
      ) : null}

      {/* Expandable all-36 Indian States/UTs coverage panel */}
      {showAllStates && stateBreakdown.length > 0 && (
        <section
          aria-label="All Indian states and UTs directory coverage"
          className="bc-card bg-white p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-bold text-[#19283E]">
                All {stateBreakdown.length} Indian States &amp; UTs (Sep 2015 directory + pilot)
              </h3>
              <p className="text-[13px] text-[#526074]">
                Click any state or UT to browse its listed blood banks and hospitals.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAllStates(false);
                handleStateSelect("");
              }}
              className="text-[13px] font-semibold text-[#BE2142] hover:underline cursor-pointer"
            >
              Show all states →
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {stateBreakdown.map((s) => {
              const active = appliedState.toLowerCase() === s.state.toLowerCase();
              return (
                <button
                  key={s.state}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setShowAllStates(false);
                    handleStateSelect(s.state);
                  }}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-[13px] transition-colors cursor-pointer ${
                    active
                      ? "border-[#BE2142] bg-[#FFEFF1]"
                      : "border-[#E5E0D8] bg-[#FCFBF9] hover:border-[#19283E]"
                  }`}
                >
                  <span className="truncate font-semibold text-[#19283E]">
                    {s.state}
                  </span>
                  <span className="shrink-0 rounded-full bg-[#E6F5ED] px-2 py-0.5 text-[11px] font-semibold text-[#115E36]">
                    {s.totalListed}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* District-wise breakdown pills */}
      {districtBreakdown.length > 0 && (
        <div
          aria-label="District-wise centre breakdown"
          className="flex flex-wrap items-center gap-2"
        >
          <span className="text-[12px] font-semibold uppercase tracking-wide text-[#526074]">
            Districts with centres:
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleDistrictFilterClick("")}
            className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer ${
              !appliedDistrict
                ? "bg-[#19283E] text-white"
                : "border border-[#D0C9BE] bg-white text-[#19283E] hover:border-[#BE2142]"
            }`}
          >
            All districts ({totalVerifiedCentres})
          </button>
          {districtBreakdown.map((d) => {
            const active =
              appliedDistrict.toLowerCase() === d.district.toLowerCase();
            return (
              <button
                key={d.district}
                type="button"
                disabled={loading}
                onClick={() => handleDistrictFilterClick(d.district)}
                className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#BE2142] text-white"
                    : "border border-[#D0C9BE] bg-white text-[#19283E] hover:border-[#BE2142]"
                }`}
              >
                {d.district}: {d.centresInRange}/{d.totalVerified} in range ·{" "}
                {d.closestDistanceKm.toFixed(1)} km
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowAllDistricts((v) => !v)}
            className="rounded-full border border-[#D0C9BE] bg-[#FCFBF9] px-3 py-1 text-[12px] font-semibold text-[#526074] hover:border-[#19283E] hover:text-[#19283E] cursor-pointer"
          >
            {showAllDistricts
              ? "Hide all 31 districts"
              : `+ ${districtsWithoutCentresCount} districts with 0 listed`}
          </button>
        </div>
      )}

      {/* Expandable all-31 Karnataka districts coverage table (closest district first) */}
      {showAllDistricts && (
        <section
          aria-label="All 31 Karnataka districts coverage"
          className="bc-card bg-white p-4 sm:p-5 space-y-3"
        >
        <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-bold text-[#19283E]">
                All 31 Karnataka districts (closest first from your search point)
              </h3>
              <p className="text-[13px] text-[#526074]">
                {districtsWithCentresCount} district
                {districtsWithCentresCount === 1 ? "" : "s"} with listed
                centres (demo + Sep 2015 directory) · {districtsWithoutCentresCount}{" "}
                with no entries in the Sep 2015 snapshot yet.
              </p>
            </div>
            <Link
              href="/register?role=blood_bank"
              className="text-[13px] font-semibold text-[#BE2142] hover:underline"
            >
              Register a blood centre →
            </Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {allDistrictCoverage.map((d) => {
              const hasCentres = d.totalVerified > 0;
              const isSelected =
                appliedDistrict.toLowerCase() === d.name.toLowerCase();
              return (
                <button
                  key={d.name}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDistrictFilterClick(d.name)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-[13px] transition-colors cursor-pointer ${
                    isSelected
                      ? "border-[#BE2142] bg-[#FFEFF1]"
                      : hasCentres
                        ? "border-[#B6E0C9] bg-[#F2FBF6] hover:border-[#18834B]"
                        : "border-[#E5E0D8] bg-[#FCFBF9] hover:border-[#19283E]"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-[#19283E]">
                      {d.hq !== d.name ? `${d.name} (${d.hq})` : d.name}
                    </span>
                    <span className="block text-[11px] text-[#526074]">
                      {d.distanceKm.toFixed(1)} km away
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      hasCentres
                        ? "bg-[#E6F5ED] text-[#115E36]"
                        : "bg-[#F0EDE8] text-[#526074]"
                    }`}
                  >
                    {hasCentres
                      ? `${d.centresInRange}/${d.totalVerified}`
                      : "0 yet"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Privacy-preserving voluntary donor availability summary (Friends2Support-style lookup without exposing donor PII) */}
      <div className="bc-card flex flex-wrap items-center justify-between gap-4 bg-[#FCFBF9] p-4 sm:px-5">
        <div className="flex items-start gap-3">
          <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FAE8EC] text-[#BE2142]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="text-[14px]">
            <p className="font-semibold text-[#19283E]">
              {donorCount} recently confirmed voluntary donor
              {donorCount === 1 ? "" : "s"} within {appliedRadiusKm} km
              {appliedGroup
                ? ` compatible with ${formatBloodGroup(appliedGroup as (typeof BLOOD_GROUPS)[number])}`
                : ""}
              {isDemoMode ? " (demo count)" : ""}
            </p>
            <p className="mt-0.5 text-[13px] text-[#526074]">
              Donor names, phone numbers, and locations stay private until a
              donor accepts your request with explicit consent.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={actionHref}
            className="bc-btn-primary !min-h-[40px] !px-4 !text-[13px]"
          >
            {actionLabel}
          </Link>
          <Link
            href="/register?role=donor"
            className="bc-btn-neutral !min-h-[40px] !px-4 !text-[13px]"
          >
            Register as donor
          </Link>
        </div>
      </div>

      {/* Results List (grouped per centre, closest first) */}
      {centres.length === 0 ? (
        <div className="bc-card bg-white p-8 text-center space-y-4">
          <div className="space-y-1.5">
            <p className="text-[18px] font-bold text-[#19283E]">
              No verified centres within {appliedRadiusKm} km
              {appliedDistrict ? ` in ${appliedDistrict} district` : " of these coordinates"}.
            </p>
            {nearestOutside ? (
              <p className="text-[15px] text-[#526074]">
                The closest verified centre currently listed is{" "}
                <strong>{nearestOutside.institutionName}</strong> (
                {nearestOutside.district ? `${nearestOutside.district} district · ` : ""}
                {nearestOutside.locality}),{" "}
                <strong>{nearestOutside.distanceKm.toFixed(1)} km away</strong>.
                Current database coverage includes {totalVerifiedCentres}{" "}
                verified pilot centre{totalVerifiedCentres === 1 ? "" : "s"}.
              </p>
            ) : (
              <p className="text-[15px] text-[#526074]">
                No verified centres are listed yet in this database. You can
                check official availability on e-RaktKosh.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {appliedDistrict && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDistrictFilterClick("")}
                className="bc-btn-secondary !min-h-[42px] !text-[14px]"
              >
                Expand to all districts
              </button>
            )}
            {nextStandardRadius && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleExpandRadius(nextStandardRadius)}
                className="bc-btn-primary !min-h-[42px] !text-[14px]"
              >
                Expand radius to {nextStandardRadius} km
              </button>
            )}
            {nearestOutside &&
              (nearestOutside.distanceKm > appliedRadiusKm ||
                Boolean(appliedDistrict)) && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    handleExpandRadius(
                      Math.max(
                        appliedRadiusKm,
                        Math.ceil(nearestOutside.distanceKm + 2)
                      ),
                      Boolean(appliedDistrict)
                    )
                  }
                  className="bc-btn-secondary !min-h-[42px] !text-[14px]"
                >
                  Expand to{" "}
                  {Math.max(
                    appliedRadiusKm,
                    Math.ceil(nearestOutside.distanceKm + 2)
                  )}{" "}
                  km
                  {nearestOutside.district
                    ? ` (${nearestOutside.district} district)`
                    : " to show nearest centre"}
                </button>
              )}
            <a
              href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
              target="_blank"
              rel="noopener noreferrer"
              className="bc-btn-neutral !min-h-[42px] !text-[14px]"
            >
              Check official e-RaktKosh
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {centres.map((centre, idx) => {
            const nextInList = centres[idx + 1] ?? null;
            const isHighlighted = highlightedCentreId === centre.institutionId;
            const isHistoric = centre.dataSource === "ogd_sep_2015";
            const isApproxPin = centre.locationPrecision === "district_approx";
            const mapHref = isApproxPin
              ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(
                  `${centre.institutionName}, ${centre.address || centre.district}, ${centre.state}`
                )}`
              : `https://www.openstreetmap.org/?mlat=${centre.location.lat}&mlon=${centre.location.lng}#map=15/${centre.location.lat}/${centre.location.lng}`;
            return (
            <article
              key={centre.institutionId}
              id={`centre-${centre.institutionId}`}
              tabIndex={-1}
              className={`bc-card bg-white p-5 sm:p-6 transition-shadow focus:outline-none ${
                isHighlighted
                  ? "ring-2 ring-[#BE2142] shadow-md"
                  : ""
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[20px] font-bold text-[#19283E]">
                      {centre.institutionName}
                    </h3>
                    {idx === 0 && (
                      <span className="rounded-full bg-[#E6F5ED] px-2.5 py-0.5 text-[12px] font-semibold text-[#115E36]">
                        Closest
                      </span>
                    )}
                    <span className="rounded-full bg-[#F0EDE8] px-2.5 py-0.5 text-[12px] font-semibold text-[#526074]">
                      {centre.categoryLabel ||
                        (centre.type === "blood_bank" ? "Blood bank" : "Hospital")}
                    </span>
                    <span className="rounded-full bg-[#EDF4FB] px-2.5 py-0.5 text-[12px] font-semibold text-[#19283E]">
                      {centre.district}
                      {centre.state && centre.state !== "Karnataka"
                        ? `, ${centre.state}`
                        : " district"}
                    </span>
                    {isHistoric ? (
                      <span className="rounded-full bg-[#FDF2DC] px-2.5 py-0.5 text-[12px] font-semibold text-[#734809]">
                        Historic dir. · Sep 2015
                      </span>
                    ) : centre.dataSource === "demo" ? (
                      <span className="rounded-full bg-[#FAE8EC] px-2.5 py-0.5 text-[12px] font-semibold text-[#BE2142]">
                        Demo partner
                      </span>
                    ) : (
                      <span className="rounded-full bg-[#E6F5ED] px-2.5 py-0.5 text-[12px] font-semibold text-[#115E36]">
                        Verified partner
                      </span>
                    )}
                    {isApproxPin && (
                      <span className="rounded-full border border-[#E8D2A3] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#734809]">
                        Approx. district centre
                      </span>
                    )}
                  </div>
                  <p className="text-[14px] text-[#526074]">
                    {centre.address}
                    {centre.locality &&
                    !centre.address.toLowerCase().includes(centre.locality.toLowerCase())
                      ? ` · ${centre.locality}`
                      : ""}
                    {centre.hours ? ` · ${centre.hours}` : ""}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px]">
                    {centre.contactPhone ? (
                      <a
                        href={`tel:${centre.contactPhone.split(/[,;/]/)[0]!.replace(/\s+/g, "")}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#19283E] hover:text-[#BE2142]"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        {centre.contactPhone}
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-[#526074]">
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        Phone not listed in source
                      </span>
                    )}
                    {centre.helpline && centre.helpline !== centre.contactPhone && (
                      <span className="text-[13px] text-[#526074]">
                        Helpline: {centre.helpline}
                      </span>
                    )}
                    {centre.email && (
                      <span className="text-[13px] text-[#526074]">
                        {centre.email}
                      </span>
                    )}
                    {centre.website && (
                      <a
                        href={
                          centre.website.startsWith("http")
                            ? centre.website
                            : `https://${centre.website}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2B6CB0] hover:underline"
                      >
                        Website
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                <span
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F0EDE8] px-3.5 py-2 text-[15px] font-bold text-[#19283E]"
                  title={
                    isApproxPin
                      ? "Distance to official district HQ (exact street GPS unavailable in Sep 2015 source)"
                      : undefined
                  }
                >
                  <MapPin className="h-4 w-4 text-[#BE2142]" aria-hidden="true" />
                  {isApproxPin ? "≈ " : ""}
                  {centre.distanceKm.toFixed(1)} km
                </span>
              </div>

              {/* Blood group stock rows (or honest historic directory notice) */}
              {isHistoric ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E0D8] pt-3 text-[13px] text-[#526074]">
                  <span className="inline-flex items-center gap-2">
                    <StatusBadge
                      variant="unreported"
                      label="Stock unreported"
                      className="!text-[12px] !px-2.5 !py-0.5"
                    />
                    <span>
                      Sep 2015 directory snapshot does not include live blood unit
                      counts. Confirm directly by phone or check e-RaktKosh.
                    </span>
                  </span>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-[#F0EDE8] border-t border-[#E5E0D8]">
                  {centre.rows.map((row) => {
                    const badge = stockFreshnessToBadge(row.freshnessState);
                    const unitsText =
                      row.freshnessState === "unreported"
                        ? "Unreported"
                        : `${row.availableUnits ?? 0} unit${
                            row.availableUnits === 1 ? "" : "s"
                          } available`;
                    return (
                      <div
                        key={`${row.institutionId}_${row.bloodGroup}`}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="inline-flex min-w-[48px] items-center justify-center rounded-lg bg-[#FAE8EC] px-2.5 py-1 text-[14px] font-extrabold text-[#BE2142]">
                            {formatBloodGroup(row.bloodGroup)}
                          </span>
                          <span className="text-[14px] font-semibold text-[#19283E]">
                            {unitsText}
                          </span>
                          <StatusBadge
                            variant={badge.variant}
                            label={badge.label}
                            className="!text-[12px] !px-2.5 !py-0.5"
                          />
                          <span className="text-[12px] text-[#526074]">
                            (Reserved: {row.reservedUnits} · Issued:{" "}
                            {row.issuedUnits})
                          </span>
                        </div>

                        <span
                          className="flex items-center gap-1 text-[12px] text-[#526074]"
                          title={
                            row.lastUpdatedAt
                              ? formatDateTime(row.lastUpdatedAt)
                              : "Not reported yet"
                          }
                        >
                          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {row.lastUpdatedAt
                            ? `Updated ${formatRelativeTime(row.lastUpdatedAt)}`
                            : "Not reported yet"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EDE8] pt-3">
                <div className="flex flex-wrap items-center gap-4">
                  <a
                    href={mapHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#BE2142] hover:underline"
                  >
                    {isApproxPin ? "Search address on map" : "View centre on map"}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <span className="text-[12px] text-[#526074]">
                    Rank #{idx + 1} closest in range
                  </span>
                </div>

                {nextInList ? (
                  <button
                    type="button"
                    onClick={() => jumpToCentre(nextInList.institutionId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0C9BE] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#19283E] hover:border-[#BE2142] hover:text-[#BE2142] cursor-pointer"
                  >
                    Go to next closest ({nextInList.distanceKm.toFixed(1)} km)
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : nextOutside ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      handleExpandRadius(
                        Math.max(
                          appliedRadiusKm,
                          Math.ceil(nextOutside.distanceKm + 1)
                        ),
                        Boolean(
                          appliedDistrict &&
                            nextOutside.district &&
                            nextOutside.district.toLowerCase() !==
                              appliedDistrict.toLowerCase()
                        )
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#BE2142] bg-[#FFEFF1] px-3 py-1.5 text-[13px] font-semibold text-[#BE2142] hover:bg-[#FAE0E4] cursor-pointer disabled:opacity-60"
                  >
                    Expand to{" "}
                    {Math.max(
                      appliedRadiusKm,
                      Math.ceil(nextOutside.distanceKm + 1)
                    )}{" "}
                    km
                    {nextOutside.district &&
                    appliedDistrict &&
                    nextOutside.district.toLowerCase() !==
                      appliedDistrict.toLowerCase()
                      ? ` (${nextOutside.district})`
                      : " for next closest"}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </article>
            );
          })}

          {/* Expand radius helper bar after results */}
          {(nextOutside || nextStandardRadius || appliedDistrict || appliedRadiusKm < 600) && (
            <div className="bc-card flex flex-wrap items-center justify-between gap-3 bg-[#FCFBF9] p-4">
              <p className="text-[14px] text-[#526074]">
                {nextOutside ? (
                  <>
                    Next closest centre outside current view:{" "}
                    <strong>{nextOutside.institutionName}</strong> (
                    {nextOutside.district ? `${nextOutside.district} district · ` : ""}
                    {nextOutside.locality}),{" "}
                    <strong>{nextOutside.distanceKm.toFixed(1)} km away</strong>.
                  </>
                ) : (
                  <>
                    Need more centres? Widen your search radius beyond{" "}
                    <strong>{appliedRadiusKm} km</strong> across neighboring
                    districts.
                  </>
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                {nextOutside && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      handleExpandRadius(
                        Math.max(
                          appliedRadiusKm,
                          Math.ceil(nextOutside.distanceKm + 1)
                        ),
                        Boolean(
                          appliedDistrict &&
                            nextOutside.district &&
                            nextOutside.district.toLowerCase() !==
                              appliedDistrict.toLowerCase()
                        )
                      )
                    }
                    className="bc-btn-primary !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Expand to{" "}
                    {Math.max(
                      appliedRadiusKm,
                      Math.ceil(nextOutside.distanceKm + 1)
                    )}{" "}
                    km
                  </button>
                )}
                {appliedDistrict && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleDistrictFilterClick("")}
                    className="bc-btn-secondary !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Include neighboring districts
                  </button>
                )}
                {nextStandardRadius && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleExpandRadius(nextStandardRadius)}
                    className="bc-btn-secondary !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Expand to {nextStandardRadius} km
                  </button>
                )}
                {appliedRadiusKm < 600 && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleExpandRadius(600, true)}
                    className="bc-btn-neutral !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Show all Karnataka
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Unmapped historic entries for the selected state/district (no GPS coordinates in source) */}
      {unmappedCount > 0 && (
        <section
          aria-label="Additional listed centres without GPS coordinates"
          className="bc-card bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[18px] font-bold text-[#19283E]">
                {unmappedCount} additional listed centre
                {unmappedCount === 1 ? "" : "s"} in {appliedState || appliedDistrict}{" "}
                <span className="text-[14px] font-normal text-[#526074]">
                  (GPS coordinates unavailable in Sep 2015 source)
                </span>
              </h3>
              <p className="text-[13px] text-[#526074]">
                We do not invent map pins for centres without coordinates in the
                source file. Use the directory page or address link to inspect all
                entries.
              </p>
            </div>
            {appliedState && (
              <Link
                href={`/blood-banks?state=${encodeURIComponent(appliedState)}`}
                className="text-[13px] font-semibold text-[#BE2142] hover:underline"
              >
                Open full {appliedState} directory →
              </Link>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {unmappedCentres.map((item) => (
              <div
                key={item.institutionId}
                className="rounded-xl border border-[#E5E0D8] bg-[#FCFBF9] p-3.5 text-[13px] space-y-1"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <strong className="text-[14px] text-[#19283E]">
                    {item.institutionName}
                  </strong>
                  <span className="rounded-full bg-[#EDF4FB] px-2 py-0.5 text-[11px] font-semibold text-[#19283E]">
                    {item.district}
                  </span>
                </div>
                <p className="text-[#526074]">{item.address}</p>
                <div className="flex flex-wrap items-center gap-3 text-[12px]">
                  <span className="text-[#526074]">
                    {item.contactPhone || "Phone not listed in source"}
                  </span>
                  <a
                    href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(
                      `${item.institutionName}, ${item.address}, ${item.state}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#BE2142] hover:underline"
                  >
                    Search map
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ))}
          </div>
          {unmappedCount > unmappedCentres.length && appliedState && (
            <p className="text-[13px] text-[#526074]">
              Showing first {unmappedCentres.length} of {unmappedCount}.{" "}
              <Link
                href={`/blood-banks?state=${encodeURIComponent(appliedState)}`}
                className="font-semibold text-[#BE2142] hover:underline"
              >
                View all in the directory →
              </Link>
            </p>
          )}
        </section>
      )}

      {/* Data scope note: component stock & camps */}
      <p className="rounded-xl border border-[#E5E0D8] bg-[#FCFBF9] px-4 py-3 text-[13px] text-[#526074]">
        <strong className="text-[#19283E]">Directory scope:</strong> BloodConnect
        reports whole-group availability entered by verified partner centres
        only. Historic Open Govt. Directory records (Sep 2015) are included for
        national lookup across all 36 States &amp; UTs, with stock marked{" "}
        <strong>unreported</strong>. It is not connected live to e-RaktKosh and
        does not store blood-component stock (PRBC, platelets, FFP) or camp
        schedules. For live official directory, stock, and camps, visit{" "}
        <a
          href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#BE2142] hover:underline"
        >
          eraktkosh.mohfw.gov.in/eraktkoshPortal/
        </a>
        .
      </p>

      {/* Donation Eligibility Check & Become a Donor path */}
      <section
        aria-label="Donor eligibility and registration"
        className="grid gap-5 pt-4 md:grid-cols-2"
      >
        <div className="rounded-[20px] bg-[#FFEFF1] p-6 sm:p-7">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#BE2142]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-[22px] font-bold text-[#19283E]">
            Check donation eligibility
          </h2>
          <p className="mt-2 text-[15px] text-[#526074]">
            Review our short English/Kannada guide and complete the preliminary
            pre-check before planning to donate. This check is{" "}
            <strong>preliminary only</strong> — qualified blood centre staff
            always make the final decision after in-person screening and
            haemoglobin testing.
          </p>
          <div className="mt-5">
            <Link href="/eligibility" className="bc-btn-primary">
              Start eligibility pre-check
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="rounded-[20px] bg-[#EDF4FB] p-6 sm:p-7">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#19283E]">
            <Heart className="h-5 w-5 text-[#BE2142]" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-[22px] font-bold text-[#19283E]">
            Become a voluntary donor
          </h2>
          <p className="mt-2 text-[15px] text-[#526074]">
            Create a donor account to manage when you are available to help.
            Your phone number stays private unless you accept a request, and
            availability automatically expires after 24 hours unless
            reconfirmed.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/register?role=donor"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#19283E] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[#243754]"
            >
              Become a donor
            </Link>
            <Link href="/awareness" className="bc-btn-neutral">
              Learn more
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
