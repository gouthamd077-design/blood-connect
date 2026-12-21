import Link from "next/link";
import { Clock, ExternalLink, Info, MapPin, Phone, Search } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import {
  OGD_SOURCE_META,
  OGD_STATES,
  findOgdStateByName,
  formatOgdAddress,
  formatOgdPhone,
  getCenterForOgdState,
  listOgdCentres,
} from "@/lib/db/ogd-directory";
import { getBackendMode } from "@/lib/env";
import {
  EXPANDING_RADIUS_STEPS,
  KARNATAKA_DISTRICTS,
  MANDYA_CENTER,
  findDistrictByName,
  findPlaceByName,
  getNextExpandingRadius,
  haversineKm,
  isWithinKarnataka,
  resolveDistrictForPlace,
} from "@/lib/domain/blood";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { StatusBadge } from "@/components/StatusBadge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Blood Banks & Hospitals Directory" };

interface DirectoryEntry {
  id: string;
  type: "blood_bank" | "hospital";
  legalName: string;
  locality: string;
  address: string;
  city: string;
  district: string;
  state: string;
  location: { lat: number; lng: number } | null;
  contactPhone: string;
  helpline?: string;
  email?: string;
  website?: string;
  categoryLabel?: string;
  hours?: string;
  distanceKm: number | null;
  dataSource: "demo" | "partner" | "ogd_sep_2015";
  locationPrecision: "source" | "district_approx" | "none";
}

const PAGE_SIZE = 60;

export default async function BloodBanksPage({
  searchParams,
}: {
  searchParams: Promise<{
    state?: string;
    district?: string;
    place?: string;
    radius?: string;
    category?: string;
    q?: string;
    lat?: string;
    lng?: string;
    page?: string;
  }>;
}) {
  const sp = await searchParams;
  const stateQuery = (sp.state ?? "").trim();
  const districtQuery = (sp.district ?? "").trim();
  const placeQuery = (sp.place ?? "").trim();
  const qQuery = (sp.q ?? "").trim();
  const categoryQuery = (sp.category ?? "").trim().toLowerCase();
  const pageNum = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  let categoryError: string | null = null;
  let stateError: string | null = null;
  let districtError: string | null = null;
  let categoryFilter: "blood_bank" | "hospital" | null = null;
  if (categoryQuery && categoryQuery !== "all") {
    if (categoryQuery === "blood_bank" || categoryQuery === "hospital") {
      categoryFilter = categoryQuery;
    } else {
      categoryError = 'Category must be "Blood bank" or "Hospital".';
    }
  }

  let matchedState: string | null = null;
  if (
    stateQuery &&
    stateQuery.toLowerCase() !== "all" &&
    stateQuery.toLowerCase() !== "all states"
  ) {
    matchedState = findOgdStateByName(stateQuery);
    if (!matchedState) {
      stateError = `Could not match "${stateQuery}" to a listed Indian state or UT.`;
    }
  }

  const isKarnatakaScope = !matchedState || matchedState === "Karnataka";
  const matchedKaDistrict = districtQuery
    ? findDistrictByName(districtQuery)
    : null;
  if (districtQuery && isKarnatakaScope && !matchedKaDistrict) {
    districtError = `Could not match "${districtQuery}" to one of the 31 Karnataka districts.`;
  }
  const effectiveDistrict = matchedKaDistrict?.name ?? (
    !isKarnatakaScope && districtQuery ? districtQuery : null
  );

  let origin = MANDYA_CENTER;
  let originLabel = "Mandya Centre";
  let coordError: string | null = null;
  let placeError: string | null = null;
  let radiusError: string | null = null;

  if (sp.lat?.trim() || sp.lng?.trim()) {
    const lat = Number(sp.lat);
    const lng = Number(sp.lng);
    if (
      sp.lat?.trim() &&
      sp.lng?.trim() &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180
    ) {
      origin = { lat, lng };
      originLabel = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    } else {
      coordError =
        "Enter valid latitude (−90 to 90) and longitude (−180 to 180).";
    }
  } else if (placeQuery) {
    const matched = findPlaceByName(placeQuery);
    if (matched) {
      origin = { lat: matched.lat, lng: matched.lng };
      originLabel = matched.name;
    } else {
      placeError = `Could not match "${placeQuery}" to a listed Karnataka district or locality. Choose from the list or enter valid latitude and longitude.`;
    }
  } else if (matchedKaDistrict) {
    origin = { lat: matchedKaDistrict.lat, lng: matchedKaDistrict.lng };
    originLabel = `${matchedKaDistrict.name} district`;
  } else if (matchedState) {
    const stateCenter = getCenterForOgdState(matchedState);
    if (stateCenter) origin = stateCenter;
    originLabel = matchedState;
  }

  let radiusKm: number | null = null;
  if (sp.radius !== undefined && sp.radius.trim() !== "") {
    const parsedRadius = Number(sp.radius);
    if (Number.isFinite(parsedRadius) && parsedRadius > 0) {
      radiusKm = parsedRadius;
    } else {
      radiusError =
        "Radius must be a positive number of kilometres. Showing all listed centres.";
    }
  }

  const hasInvalidLocationQuery = Boolean(
    coordError || placeError || stateError || districtError || categoryError
  );

  const isDemoMode = getBackendMode() === "demo";
  const [user, institutions] = await Promise.all([
    getSessionUser(),
    getStore().listInstitutions(),
  ]);

  const partnerItems: DirectoryEntry[] = institutions
    .filter(
      (i) =>
        i.verificationStatus === "verified" &&
        (!categoryFilter || i.type === categoryFilter)
    )
    .map((i) => ({
      id: i.id,
      type: i.type,
      legalName: i.legalName,
      locality: i.locality,
      address: i.address,
      city: i.city,
      district: resolveDistrictForPlace(i.city, i.locality),
      state: "Karnataka",
      location: i.location,
      contactPhone: i.contactPhone,
      hours: i.hours,
      distanceKm: haversineKm(origin, i.location),
      dataSource: isDemoMode ? "demo" : "partner",
      locationPrecision: "source",
    }));

  const historicItems: DirectoryEntry[] = listOgdCentres({
    category: categoryFilter,
  }).map((row) => ({
    id: row.id,
    type: row.type,
    legalName: row.name,
    locality: row.city || row.district,
    address: formatOgdAddress(row),
    city: row.city || row.district,
    district: row.district,
    state: row.state,
    location:
      row.lat !== null && row.lng !== null
        ? { lat: row.lat, lng: row.lng }
        : null,
    contactPhone: formatOgdPhone(row),
    helpline: row.helpline || undefined,
    email: row.email || undefined,
    website: row.website || undefined,
    categoryLabel: row.category || undefined,
    hours: row.hours || undefined,
    distanceKm:
      row.lat !== null && row.lng !== null
        ? haversineKm(origin, { lat: row.lat, lng: row.lng })
        : null,
    dataSource: "ogd_sep_2015",
    locationPrecision: row.locationPrecision,
  }));

  const allCombined = [...partnerItems, ...historicItems].sort((a, b) => {
    // Keep distance-ranked entries first when a radius or coordinate is active
    if (a.distanceKm !== null && b.distanceKm !== null) {
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    } else if (a.distanceKm !== null) {
      return -1;
    } else if (b.distanceKm !== null) {
      return 1;
    }
    return a.legalName.localeCompare(b.legalName);
  });

  const qNorm = qQuery.toLowerCase();
  const scoped = allCombined.filter((i) => {
    if (matchedState && i.state.toLowerCase() !== matchedState.toLowerCase()) {
      return false;
    }
    if (
      effectiveDistrict &&
      i.district.toLowerCase() !== effectiveDistrict.toLowerCase()
    ) {
      return false;
    }
    if (
      qNorm &&
      !`${i.legalName} ${i.city} ${i.district} ${i.state} ${i.address}`
        .toLowerCase()
        .includes(qNorm)
    ) {
      return false;
    }
    return true;
  });

  const filteredAll = hasInvalidLocationQuery
    ? []
    : radiusKm !== null
      ? scoped.filter((i) => i.distanceKm !== null && i.distanceKm <= radiusKm)
      : scoped;

  const totalPages = Math.max(1, Math.ceil(filteredAll.length / PAGE_SIZE));
  const safePage = Math.min(pageNum, totalPages);
  const visible = filteredAll.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  // Group current page district-wise (keeping closest/state order)
  const groupedDistricts: Array<{
    key: string;
    state: string;
    district: string;
    closestDistanceKm: number | null;
    centres: DirectoryEntry[];
  }> = [];
  const groupMap = new Map<string, (typeof groupedDistricts)[number]>();
  for (const inst of visible) {
    const key = `${inst.state}::${inst.district}`;
    const existing = groupMap.get(key);
    if (existing) {
      existing.centres.push(inst);
      if (
        inst.distanceKm !== null &&
        (existing.closestDistanceKm === null ||
          inst.distanceKm < existing.closestDistanceKm)
      ) {
        existing.closestDistanceKm = inst.distanceKm;
      }
    } else {
      const entry = {
        key,
        state: inst.state,
        district: inst.district,
        closestDistanceKm: inst.distanceKm,
        centres: [inst],
      };
      groupMap.set(key, entry);
      groupedDistricts.push(entry);
    }
  }

  const fallbackPool = (scoped.length > 0 ? scoped : allCombined).filter(
    (i) => i.distanceKm !== null
  );
  const nearestOutside =
    !hasInvalidLocationQuery && visible.length === 0 && fallbackPool.length > 0
      ? fallbackPool[0]!
      : null;

  const nextStepKm =
    radiusKm !== null ? getNextExpandingRadius(radiusKm) : null;

  // Build pagination & filter helper URLs
  function buildHref(overrides: Record<string, string | null>) {
    const params = new URLSearchParams();
    const base: Record<string, string> = {};
    if (matchedState) base.state = matchedState;
    if (effectiveDistrict) base.district = effectiveDistrict;
    if (categoryFilter) base.category = categoryFilter;
    if (radiusKm !== null) base.radius = String(radiusKm);
    if (qQuery) base.q = qQuery;
    if (sp.lat?.trim() && sp.lng?.trim() && !coordError) {
      base.lat = sp.lat.trim();
      base.lng = sp.lng.trim();
    }
    for (const [k, v] of Object.entries(base)) params.set(k, v);
    for (const [k, v] of Object.entries(overrides)) {
      if (v === null || v === "") params.delete(k);
      else params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `/blood-banks?${qs}` : "/blood-banks";
  }

  // Coverage stats for Karnataka's 31 districts
  const kaCentres = allCombined.filter((i) => i.state === "Karnataka");
  const kaDistrictCounts = new Map<string, number>();
  for (const c of kaCentres) {
    kaDistrictCounts.set(c.district, (kaDistrictCounts.get(c.district) ?? 0) + 1);
  }
  const kaCoveredCount = KARNATAKA_DISTRICTS.filter(
    (d) => (kaDistrictCounts.get(d.name) ?? 0) > 0
  ).length;

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
              India blood banks &amp; hospitals directory
            </h1>
            <p className="mt-2 text-[16px] text-[#526074]">
              Browse {OGD_SOURCE_META.statesCount} Indian States &amp; UTs (
              {allCombined.length.toLocaleString("en-IN")} total listings: {" "}
              {partnerItems.length} {isDemoMode ? "demo pilot" : "verified partner"} +{" "}
              {historicItems.length.toLocaleString("en-IN")} historic Sep 2015 Open
              Govt. directory entries).
            </p>
          </div>
          <a
            href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
            target="_blank"
            rel="noopener noreferrer"
            className="bc-btn-neutral !min-h-[42px] !text-[14px] shrink-0"
          >
            Check live e-RaktKosh
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {/* Honest historic source banner */}
        <div
          role="status"
          className="mt-5 flex flex-wrap items-start gap-2.5 rounded-2xl border border-[#D9E2EC] bg-[#F5F8FC] px-4 py-3 text-[13px] text-[#1E3A5F]"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2B6CB0]" aria-hidden="true" />
          <span>
            <strong>Source disclosure:</strong> Entries labelled{" "}
            <strong>Historic dir. · Sep 2015</strong> come from the uploaded{" "}
            <code>Blood_bank_updated-sep_2015.xls</code> Open Government Data
            snapshot. They do <strong>not</strong> contain live blood stock counts,
            and entries marked <strong>Approx. district centre</strong> use the
            official district headquarters because street GPS coordinates were
            missing in the source file. Confirm phone numbers and availability
            directly before travelling.
          </span>
        </div>

        {/* Zero-JS GET filter form */}
        <form
          key={`${matchedState ?? ""}|${effectiveDistrict ?? ""}|${categoryFilter ?? ""}|${radiusKm ?? ""}|${qQuery}|${sp.lat ?? ""}|${sp.lng ?? ""}`}
          method="GET"
          action="/blood-banks"
          className="bc-card mt-5 bg-white p-5 sm:p-6"
        >
          <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6 lg:items-end">
            <div>
              <label
                htmlFor="bb-state"
                className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
              >
                State / UT ({OGD_STATES.length})
              </label>
              <select
                id="bb-state"
                name="state"
                defaultValue={matchedState ?? ""}
                className="bc-input"
              >
                <option value="">All states &amp; UTs</option>
                {OGD_STATES.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} ({s.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bb-district"
                className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
              >
                {isKarnatakaScope ? "Karnataka district (31)" : "District"}
              </label>
              {isKarnatakaScope ? (
                <select
                  id="bb-district"
                  name="district"
                  defaultValue={matchedKaDistrict?.name ?? ""}
                  className="bc-input"
                >
                  <option value="">All districts</option>
                  {KARNATAKA_DISTRICTS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.hq !== d.name ? `${d.name} (${d.hq})` : d.name} ·{" "}
                      {kaDistrictCounts.get(d.name) ?? 0}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="bb-district"
                  name="district"
                  type="text"
                  defaultValue={effectiveDistrict ?? ""}
                  placeholder="Optional district name"
                  className="bc-input"
                />
              )}
            </div>

            <div>
              <label
                htmlFor="bb-q"
                className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
              >
                Search name / town
              </label>
              <input
                id="bb-q"
                name="q"
                type="search"
                defaultValue={qQuery}
                placeholder="e.g. Red Cross, AIIMS"
                className="bc-input"
              />
            </div>

            <div>
              <label
                htmlFor="bb-category"
                className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
              >
                Category
              </label>
              <select
                id="bb-category"
                name="category"
                defaultValue={categoryFilter ?? ""}
                className="bc-input"
              >
                <option value="">All categories</option>
                <option value="blood_bank">Blood bank</option>
                <option value="hospital">Hospital</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="bb-radius"
                className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
              >
                Radius (km)
              </label>
              <select
                id="bb-radius"
                name="radius"
                defaultValue={radiusKm !== null ? String(radiusKm) : ""}
                className="bc-input"
              >
                <option value="">All listed centres</option>
                {EXPANDING_RADIUS_STEPS.map((km) => (
                  <option key={km} value={String(km)}>
                    Within {km} km
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#19283E] px-5 text-[15px] font-semibold text-white hover:bg-[#243754] cursor-pointer"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Filter
            </button>
          </div>
          {coordError && (
            <p role="alert" className="mt-3 text-[13px] font-medium text-[#751D29]">
              {coordError}
            </p>
          )}
          {placeError && (
            <p role="alert" className="mt-3 text-[13px] font-medium text-[#751D29]">
              {placeError}
            </p>
          )}
          {stateError && (
            <p role="alert" className="mt-3 text-[13px] font-medium text-[#751D29]">
              {stateError}
            </p>
          )}
          {districtError && (
            <p role="alert" className="mt-3 text-[13px] font-medium text-[#751D29]">
              {districtError}
            </p>
          )}
          {categoryError && (
            <p role="alert" className="mt-3 text-[13px] font-medium text-[#751D29]">
              {categoryError}
            </p>
          )}
          {radiusError && (
            <p role="alert" className="mt-3 text-[13px] font-medium text-[#751D29]">
              {radiusError}
            </p>
          )}
          {!isWithinKarnataka(origin) && !matchedState && !hasInvalidLocationQuery && (
            <p role="status" className="mt-3 text-[13px] text-[#734809]">
              Distances measured from {originLabel} across all listed Indian
              states &amp; UTs.
            </p>
          )}
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-[14px] text-[#526074]">
          <p>
            {hasInvalidLocationQuery ? (
              <span>Fix the location or filters above to view listings.</span>
            ) : (
              <>
                Showing{" "}
                <strong className="text-[#19283E]">
                  {filteredAll.length === 0
                    ? 0
                    : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredAll.length)}`}
                </strong>{" "}
                of{" "}
                <strong className="text-[#19283E]">
                  {filteredAll.length.toLocaleString("en-IN")}
                </strong>{" "}
                matching centres
                {matchedState ? ` in ${matchedState}` : " across all 36 States & UTs"}
                {effectiveDistrict ? ` · ${effectiveDistrict}` : ""}
                {radiusKm !== null ? ` within ${radiusKm} km of ${originLabel}` : ""}
                {qQuery ? ` matching “${qQuery}”` : ""}.
              </>
            )}
          </p>
          {(matchedState || effectiveDistrict || categoryFilter || qQuery || radiusKm !== null || sp.lat || sp.lng) && (
            <Link
              href="/blood-banks"
              className="font-semibold text-[#BE2142] hover:underline"
            >
              Reset filters
            </Link>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="bc-card mt-5 bg-white p-8 text-center space-y-3">
            <p className="text-[18px] font-bold text-[#19283E]">
              {hasInvalidLocationQuery
                ? "Enter a valid state, district, or coordinates to view listings."
                : radiusKm !== null
                  ? `No mapped centres within ${radiusKm} km of ${originLabel}.`
                  : "No matching blood banks or hospitals found."}
            </p>
            {nearestOutside && nearestOutside.distanceKm !== null && (
              <p className="text-[15px] text-[#526074]">
                The closest mapped centre is{" "}
                <strong>{nearestOutside.legalName}</strong> (
                {nearestOutside.district}, {nearestOutside.state}),{" "}
                <strong>{nearestOutside.distanceKm.toFixed(1)} km away</strong>.
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              {nearestOutside && nearestOutside.distanceKm !== null && (
                <Link
                  href={buildHref({
                    radius: String(Math.ceil(nearestOutside.distanceKm + 2)),
                    page: null,
                  })}
                  className="bc-btn-primary !min-h-[42px] !text-[14px]"
                >
                  Expand to {Math.ceil(nearestOutside.distanceKm + 2)} km
                </Link>
              )}
              {nextStepKm !== null && !nearestOutside && (
                <Link
                  href={buildHref({ radius: String(nextStepKm), page: null })}
                  className="bc-btn-secondary !min-h-[42px] !text-[14px]"
                >
                  Expand to {nextStepKm} km
                </Link>
              )}
              <Link
                href={buildHref({ radius: null, page: null })}
                className="bc-btn-neutral !min-h-[42px] !text-[14px]"
              >
                Show all without radius limit
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {groupedDistricts.map((group) => (
              <section key={group.key} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E0D8] pb-2">
                  <h2 className="text-[20px] font-extrabold text-[#19283E]">
                    {group.district}
                    <span className="ml-2 text-[15px] font-semibold text-[#526074]">
                      · {group.state}
                    </span>
                  </h2>
                  <span className="text-[13px] font-semibold text-[#526074]">
                    {group.centres.length} shown on page
                    {group.closestDistanceKm !== null
                      ? ` · closest ${group.closestDistanceKm.toFixed(1)} km`
                      : " · GPS unavailable in source"}
                  </span>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  {group.centres.map((inst) => {
                    const isHistoric = inst.dataSource === "ogd_sep_2015";
                    const isApproxPin = inst.locationPrecision === "district_approx";
                    const mapHref =
                      inst.location && inst.locationPrecision === "source"
                        ? `https://www.openstreetmap.org/?mlat=${inst.location.lat}&mlon=${inst.location.lng}#map=15/${inst.location.lat}/${inst.location.lng}`
                        : `https://www.openstreetmap.org/search?query=${encodeURIComponent(
                            `${inst.legalName}, ${inst.address}, ${inst.state}`
                          )}`;
                    return (
                      <article key={inst.id} className="bc-card p-6">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <h3 className="text-[19px] font-bold text-[#19283E]">
                              {inst.legalName}
                            </h3>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-block rounded-full bg-[#F0EDE8] px-2.5 py-0.5 text-[12px] font-semibold text-[#526074]">
                                {inst.categoryLabel ||
                                  (inst.type === "blood_bank"
                                    ? "Blood bank"
                                    : "Hospital")}
                              </span>
                              <span className="inline-block rounded-full bg-[#EDF4FB] px-2.5 py-0.5 text-[12px] font-semibold text-[#19283E]">
                                {inst.district}
                              </span>
                              {isApproxPin && (
                                <span className="inline-block rounded-full border border-[#E8D2A3] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#734809]">
                                  Approx. district pin
                                </span>
                              )}
                              {inst.locationPrecision === "none" && (
                                <span className="inline-block rounded-full bg-[#F0EDE8] px-2 py-0.5 text-[11px] font-semibold text-[#526074]">
                                  No GPS in source
                                </span>
                              )}
                            </div>
                          </div>
                          {isHistoric ? (
                            <StatusBadge
                              variant="pending"
                              label="Historic dir. · Sep 2015"
                            />
                          ) : inst.dataSource === "demo" ? (
                            <StatusBadge variant="verified" label="Demo partner" />
                          ) : (
                            <StatusBadge variant="verified" label="Verified listing" />
                          )}
                        </div>

                        <div className="mt-4 space-y-2 text-[14px] text-[#526074]">
                          <p className="flex items-start gap-2">
                            <MapPin
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#BE2142]"
                              aria-hidden="true"
                            />
                            <span>
                              {inst.address}
                              {inst.distanceKm !== null
                                ? ` (${isApproxPin ? "≈ " : ""}${inst.distanceKm.toFixed(1)} km from ${originLabel})`
                                : ""}
                            </span>
                          </p>
                          <p className="flex items-center gap-2">
                            <Phone
                              className="h-4 w-4 shrink-0 text-[#526074]"
                              aria-hidden="true"
                            />
                            {inst.contactPhone ? (
                              <a
                                href={`tel:${inst.contactPhone.split(/[,;/]/)[0]!.replace(/\s+/g, "")}`}
                                className="font-semibold text-[#19283E] hover:text-[#BE2142]"
                              >
                                {inst.contactPhone}
                              </a>
                            ) : (
                              <span>Phone not listed in source</span>
                            )}
                          </p>
                          {inst.hours && (
                            <p className="flex items-center gap-2">
                              <Clock
                                className="h-4 w-4 shrink-0 text-[#526074]"
                                aria-hidden="true"
                              />
                              <span>{inst.hours}</span>
                            </p>
                          )}
                        </div>

                        <div className="mt-5 flex flex-wrap items-center gap-3">
                          {inst.location && (
                            <Link
                              href={`/find-blood?state=${encodeURIComponent(
                                inst.state
                              )}&lat=${encodeURIComponent(
                                String(inst.location.lat)
                              )}&lng=${encodeURIComponent(
                                String(inst.location.lng)
                              )}&radius=25`}
                              className="bc-btn-secondary !min-h-[40px] !text-[13px]"
                            >
                              Search nearby
                            </Link>
                          )}
                          <a
                            href={mapHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#BE2142] hover:underline"
                          >
                            {inst.locationPrecision === "source"
                              ? "OpenStreetMap"
                              : "Search map"}
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* Pagination */}
            {totalPages > 1 && (
              <nav
                aria-label="Directory pagination"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E0D8] bg-white px-5 py-3.5"
              >
                <span className="text-[14px] text-[#526074]">
                  Page <strong className="text-[#19283E]">{safePage}</strong> of{" "}
                  <strong className="text-[#19283E]">{totalPages}</strong>
                </span>
                <div className="flex gap-2">
                  {safePage > 1 && (
                    <Link
                      href={buildHref({ page: String(safePage - 1) })}
                      className="bc-btn-neutral !min-h-[40px] !px-4 !text-[13px]"
                    >
                      Previous
                    </Link>
                  )}
                  {safePage < totalPages && (
                    <Link
                      href={buildHref({ page: String(safePage + 1) })}
                      className="bc-btn-primary !min-h-[40px] !px-4 !text-[13px]"
                    >
                      Next page
                    </Link>
                  )}
                </div>
              </nav>
            )}
          </div>
        )}

        {/* All 36 Indian States & UTs index */}
        <details className="mt-8 bc-card bg-white p-5">
          <summary className="cursor-pointer text-[15px] font-bold text-[#19283E]">
            Browse all {OGD_STATES.length} Indian States &amp; UTs (
            {OGD_SOURCE_META.retainedCount.toLocaleString("en-IN")} Sep 2015
            listings)
          </summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {OGD_STATES.map((s) => (
              <Link
                key={s.name}
                href={`/blood-banks?state=${encodeURIComponent(s.name)}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E0D8] bg-[#FCFBF9] px-3 py-2 text-[13px] text-[#19283E] hover:border-[#BE2142]"
              >
                <span className="truncate font-semibold">{s.name}</span>
                <span className="shrink-0 text-[11px] font-semibold text-[#115E36]">
                  {s.count}
                </span>
              </Link>
            ))}
          </div>
        </details>

        {/* All 31 Karnataka districts coverage index */}
        <details className="mt-4 bc-card bg-white p-5">
          <summary className="cursor-pointer text-[15px] font-bold text-[#19283E]">
            Karnataka district-wise coverage ({kaCoveredCount}/31 districts listed
            · {KARNATAKA_DISTRICTS.length - kaCoveredCount} with 0 in Sep 2015
            snapshot)
          </summary>
          <p className="mt-2 text-[13px] text-[#526074]">
            Counts combine BloodConnect {isDemoMode ? "demo pilot " : "partner "}
            centres and the uploaded Sep 2015 Open Govt. Blood Bank Directory.
            Click any district to inspect its entries.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {KARNATAKA_DISTRICTS.map((d) => {
              const count = kaDistrictCounts.get(d.name) ?? 0;
              return (
                <Link
                  key={d.name}
                  href={`/blood-banks?state=Karnataka&district=${encodeURIComponent(d.name)}`}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[13px] ${
                    count > 0
                      ? "border-[#B6E0C9] bg-[#F2FBF6] text-[#115E36] hover:border-[#18834B]"
                      : "border-[#E5E0D8] bg-[#FCFBF9] text-[#526074] hover:border-[#19283E]"
                  }`}
                >
                  <span className="truncate font-semibold">
                    {d.hq !== d.name ? `${d.name} (${d.hq})` : d.name}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold">
                    {count > 0 ? `${count} listed` : "0 in snapshot"}
                  </span>
                </Link>
              );
            })}
          </div>
        </details>

        <p className="mt-6 rounded-xl border border-[#E5E0D8] bg-[#FCFBF9] px-4 py-3 text-[13px] text-[#526074]">
          <strong className="text-[#19283E]">Data scope:</strong> BloodConnect
          is not integrated live with e-RaktKosh. Historic Open Govt. Directory
          records (Sep 2015) carry no live unit counts, blood-component stock, or
          camp schedules. For live official lookup, visit{" "}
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

        <div className="mt-6 bc-card bg-[#FCFBF9] p-6">
          <h2 className="text-[18px] font-bold text-[#19283E]">
            Operate a licensed hospital or blood bank?
          </h2>
          <p className="mt-1.5 text-[15px] text-[#526074]">
            Register your facility for verification to publish live blood-group
            availability. Stock publishing stays disabled until an administrator
            approves your submitted details.
          </p>
          <div className="mt-4">
            <Link href="/register?role=hospital" className="bc-btn-primary">
              Register institution
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
