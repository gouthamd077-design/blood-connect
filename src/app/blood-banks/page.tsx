import Link from "next/link";
import { Clock, ExternalLink, MapPin, Phone, Search } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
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
export const metadata = { title: "Nearby Blood Banks" };

export default async function BloodBanksPage({
  searchParams,
}: {
  searchParams: Promise<{
    district?: string;
    place?: string;
    radius?: string;
    category?: string;
    lat?: string;
    lng?: string;
  }>;
}) {
  const sp = await searchParams;
  const districtQuery = (sp.district ?? "").trim();
  const placeQuery = (sp.place ?? "").trim();
  const categoryQuery = (sp.category ?? "").trim().toLowerCase();
  let categoryError: string | null = null;
  let districtError: string | null = null;
  let categoryFilter: "blood_bank" | "hospital" | null = null;
  if (categoryQuery && categoryQuery !== "all") {
    if (categoryQuery === "blood_bank" || categoryQuery === "hospital") {
      categoryFilter = categoryQuery;
    } else {
      categoryError = 'Category must be "Blood bank" or "Hospital".';
    }
  }

  const matchedDistrict = districtQuery
    ? findDistrictByName(districtQuery)
    : null;
  if (districtQuery && !matchedDistrict) {
    districtError = `Could not match "${districtQuery}" to one of the 31 Karnataka districts.`;
  }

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
  } else if (matchedDistrict) {
    origin = { lat: matchedDistrict.lat, lng: matchedDistrict.lng };
    originLabel = `${matchedDistrict.name} district`;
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
    coordError || placeError || districtError || categoryError
  );

  const [user, institutions] = await Promise.all([
    getSessionUser(),
    getStore().listInstitutions(),
  ]);

  const allVerifiedAllDistricts = institutions
    .filter(
      (i) =>
        i.verificationStatus === "verified" &&
        (!categoryFilter || i.type === categoryFilter)
    )
    .map((i) => ({
      ...i,
      district: resolveDistrictForPlace(i.city, i.locality),
      distanceKm: haversineKm(origin, i.location),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const allVerified = matchedDistrict
    ? allVerifiedAllDistricts.filter(
        (i) => i.district.toLowerCase() === matchedDistrict.name.toLowerCase()
      )
    : allVerifiedAllDistricts;

  const visible =
    hasInvalidLocationQuery
      ? []
      : radiusKm !== null
        ? allVerified.filter((i) => i.distanceKm <= radiusKm)
        : allVerified;

  // Group visible centres district-wise (districts sorted by closest centre)
  const groupedDistricts: Array<{
    district: string;
    closestDistanceKm: number;
    centres: typeof visible;
  }> = [];
  const districtMap = new Map<string, typeof visible>();
  for (const inst of visible) {
    const arr = districtMap.get(inst.district);
    if (arr) arr.push(inst);
    else districtMap.set(inst.district, [inst]);
  }
  for (const [district, centres] of districtMap.entries()) {
    groupedDistricts.push({
      district,
      closestDistanceKm: centres[0]!.distanceKm,
      centres,
    });
  }
  groupedDistricts.sort((a, b) => a.closestDistanceKm - b.closestDistanceKm);

  const fallbackPool =
    allVerified.length > 0 ? allVerified : allVerifiedAllDistricts;
  const nearestOutside =
    !hasInvalidLocationQuery && visible.length === 0 && fallbackPool.length > 0
      ? fallbackPool[0]!
      : null;

  const nextStepKm =
    radiusKm !== null ? getNextExpandingRadius(radiusKm) : null;

  const clearRadiusParams = new URLSearchParams();
  if (matchedDistrict) clearRadiusParams.set("district", matchedDistrict.name);
  if (placeQuery && !placeError) clearRadiusParams.set("place", placeQuery);
  if (categoryFilter) clearRadiusParams.set("category", categoryFilter);
  if (sp.lat?.trim() && sp.lng?.trim() && !coordError) {
    clearRadiusParams.set("lat", sp.lat.trim());
    clearRadiusParams.set("lng", sp.lng.trim());
  }
  const clearRadiusHref =
    clearRadiusParams.toString().length > 0
      ? `/blood-banks?${clearRadiusParams.toString()}`
      : "/blood-banks";

  const expandAllDistrictsParams = new URLSearchParams();
  if (categoryFilter) expandAllDistrictsParams.set("category", categoryFilter);
  if (sp.lat?.trim() && sp.lng?.trim() && !coordError) {
    expandAllDistrictsParams.set("lat", sp.lat.trim());
    expandAllDistrictsParams.set("lng", sp.lng.trim());
  } else if (matchedDistrict) {
    expandAllDistrictsParams.set("lat", String(matchedDistrict.lat));
    expandAllDistrictsParams.set("lng", String(matchedDistrict.lng));
  }
  const expandAllDistrictsHref =
    expandAllDistrictsParams.toString().length > 0
      ? `/blood-banks?${expandAllDistrictsParams.toString()}`
      : "/blood-banks";

  const expandToNearestParams = new URLSearchParams(
    matchedDistrict && allVerified.length === 0
      ? expandAllDistrictsParams
      : clearRadiusParams
  );
  const expandToNearestHref = nearestOutside
    ? (() => {
        expandToNearestParams.set(
          "radius",
          String(Math.ceil(nearestOutside.distanceKm + 1))
        );
        return `/blood-banks?${expandToNearestParams.toString()}`;
      })()
    : null;

  const isDemoMode = getBackendMode() === "demo";

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
              Nearby blood banks &amp; hospitals
            </h1>
            <p className="mt-2 text-[16px] text-[#526074]">
              Verified institutions ordered closest first from your chosen
              Karnataka location. Pending or rejected registrations are excluded
              from public listings.
            </p>
          </div>
          <a
            href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
            target="_blank"
            rel="noopener noreferrer"
            className="bc-btn-neutral !min-h-[42px] !text-[14px] shrink-0"
          >
            Check official e-RaktKosh
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {/* Karnataka district-wise, category & expanding radius filter (works with or without JS via GET) */}
        <form
          key={`${matchedDistrict?.name ?? districtQuery}|${categoryFilter ?? ""}|${radiusKm ?? ""}|${sp.lat ?? ""}|${sp.lng ?? ""}`}
          method="GET"
          action="/blood-banks"
          className="bc-card mt-6 bg-white p-5 sm:p-6"
        >
          <div className="grid gap-4 md:grid-cols-[1.35fr_0.85fr_0.9fr_0.65fr_0.65fr_auto] md:items-end">
            <div>
              <label
                htmlFor="bb-district"
                className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
              >
                Karnataka district (31)
              </label>
              <select
                id="bb-district"
                name="district"
                defaultValue={matchedDistrict?.name ?? ""}
                className="bc-input"
              >
                <option value="">All districts (expand by radius)</option>
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.hq !== d.name ? `${d.name} (${d.hq})` : d.name} · {d.labelKn}
                  </option>
                ))}
              </select>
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
                    {km === 600 ? "Expand up to 600 km (all Karnataka)" : `Within ${km} km`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bb-lat"
                className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
              >
                Lat <span className="font-normal text-[#526074]">(opt.)</span>
              </label>
              <input
                id="bb-lat"
                name="lat"
                type="number"
                step="any"
                min={-90}
                max={90}
                defaultValue={sp.lat ?? ""}
                placeholder="12.5218"
                className="bc-input"
              />
            </div>

            <div>
              <label
                htmlFor="bb-lng"
                className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
              >
                Lng <span className="font-normal text-[#526074]">(opt.)</span>
              </label>
              <input
                id="bb-lng"
                name="lng"
                type="number"
                step="any"
                min={-180}
                max={180}
                defaultValue={sp.lng ?? ""}
                placeholder="76.8951"
                className="bc-input"
              />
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
          {!isWithinKarnataka(origin) && !hasInvalidLocationQuery && (
            <p role="status" className="mt-3 text-[13px] text-[#734809]">
              Coordinates appear outside Karnataka — showing distances from your
              entered point.
            </p>
          )}
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-[14px] text-[#526074]">
          <p>
            {hasInvalidLocationQuery ? (
              <span>Fix the location or coordinates above to view distances.</span>
            ) : (
              <>
                Showing <strong className="text-[#19283E]">{visible.length}</strong>{" "}
                of {allVerifiedAllDistricts.length} verified centre
                {allVerifiedAllDistricts.length === 1 ? "" : "s"} across{" "}
                <strong className="text-[#19283E]">{groupedDistricts.length}</strong>{" "}
                district{groupedDistricts.length === 1 ? "" : "s"}, sorted closest first from{" "}
                <strong className="text-[#19283E]">{originLabel}</strong>
                {matchedDistrict ? ` (filtered to ${matchedDistrict.name} district)` : ""}
                {radiusKm !== null ? ` within ${radiusKm} km` : ""}.
                {isDemoMode ? " (Demo listings — not live hospital directory.)" : ""}
              </>
            )}
          </p>
          {(matchedDistrict || districtQuery || placeQuery || categoryFilter || radiusKm !== null || sp.lat || sp.lng) && (
            <Link
              href="/blood-banks"
              className="font-semibold text-[#BE2142] hover:underline"
            >
              Show all centres
            </Link>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="bc-card mt-5 bg-white p-8 text-center space-y-3">
            <p className="text-[18px] font-bold text-[#19283E]">
              {hasInvalidLocationQuery
                ? "Enter a valid Karnataka district, location, or coordinates to view nearby centres."
                : matchedDistrict && allVerified.length === 0
                  ? `No verified centres listed in ${matchedDistrict.name} district yet.`
                  : radiusKm !== null
                    ? `No verified centres within ${radiusKm} km of ${originLabel}.`
                    : "No verified centres are listed yet."}
            </p>
            {nearestOutside && (
              <p className="text-[15px] text-[#526074]">
                The closest verified centre currently listed is{" "}
                <strong>{nearestOutside.legalName}</strong> (
                {nearestOutside.district} district · {nearestOutside.locality}),{" "}
                <strong>{nearestOutside.distanceKm.toFixed(1)} km away</strong>.
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              {expandToNearestHref && nearestOutside && (
                <Link
                  href={expandToNearestHref}
                  className="bc-btn-primary !min-h-[42px] !text-[14px]"
                >
                  Expand to {Math.ceil(nearestOutside.distanceKm + 1)} km
                  {matchedDistrict && allVerified.length === 0
                    ? ` across districts (${nearestOutside.district})`
                    : " (nearest centre)"}
                </Link>
              )}
              {matchedDistrict && (
                <Link
                  href={expandAllDistrictsHref}
                  className="bc-btn-secondary !min-h-[42px] !text-[14px]"
                >
                  Expand to all districts
                </Link>
              )}
              {nextStepKm !== null && !nearestOutside && (
                <Link
                  href={`${clearRadiusHref}${clearRadiusHref.includes("?") ? "&" : "?"}radius=${nextStepKm}`}
                  className="bc-btn-secondary !min-h-[42px] !text-[14px]"
                >
                  Expand to {nextStepKm} km
                </Link>
              )}
              <Link
                href={clearRadiusHref}
                className="bc-btn-neutral !min-h-[42px] !text-[14px]"
              >
                Show all listed centres
              </Link>
              {!hasInvalidLocationQuery && (
                <Link
                  href={`/find-blood?lat=${encodeURIComponent(
                    String(origin.lat)
                  )}&lng=${encodeURIComponent(String(origin.lng))}&radius=${
                    nearestOutside
                      ? Math.ceil(nearestOutside.distanceKm + 1)
                      : 25
                  }`}
                  className="bc-btn-neutral !min-h-[42px] !text-[14px]"
                >
                  Open expanding map search
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {groupedDistricts.map((group) => (
              <section key={group.district} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E0D8] pb-2">
                  <h2 className="text-[20px] font-extrabold text-[#19283E]">
                    {group.district} district
                  </h2>
                  <span className="text-[13px] font-semibold text-[#526074]">
                    {group.centres.length} verified centre
                    {group.centres.length === 1 ? "" : "s"} · closest{" "}
                    {group.closestDistanceKm.toFixed(1)} km
                  </span>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  {group.centres.map((inst, idx) => (
                    <article key={inst.id} className="bc-card p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <h3 className="text-[20px] font-bold text-[#19283E]">
                            {inst.legalName}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {idx === 0 && group === groupedDistricts[0] && (
                              <span className="inline-block rounded-full bg-[#E6F5ED] px-2.5 py-0.5 text-[12px] font-semibold text-[#115E36]">
                                Closest to {originLabel}
                              </span>
                            )}
                            <span className="inline-block rounded-full bg-[#F0EDE8] px-2.5 py-0.5 text-[12px] font-semibold text-[#526074]">
                              {inst.type === "blood_bank" ? "Blood bank" : "Hospital"}
                            </span>
                            <span className="inline-block rounded-full bg-[#EDF4FB] px-2.5 py-0.5 text-[12px] font-semibold text-[#19283E]">
                              {inst.district}
                            </span>
                          </div>
                        </div>
                        <StatusBadge variant="verified" label="Verified listing" />
                      </div>

                      <div className="mt-4 space-y-2 text-[15px] text-[#526074]">
                        <p className="flex items-start gap-2">
                          <MapPin
                            className="mt-1 h-4 w-4 shrink-0 text-[#BE2142]"
                            aria-hidden="true"
                          />
                          <span>
                            {inst.address} ({inst.distanceKm.toFixed(1)} km from{" "}
                            {originLabel})
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Phone
                            className="h-4 w-4 shrink-0 text-[#526074]"
                            aria-hidden="true"
                          />
                          <a
                            href={`tel:${inst.contactPhone.replace(/\s+/g, "")}`}
                            className="font-semibold text-[#19283E] hover:text-[#BE2142]"
                          >
                            {inst.contactPhone}
                          </a>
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
                        <Link
                          href={`/find-blood?lat=${encodeURIComponent(
                            String(inst.location.lat)
                          )}&lng=${encodeURIComponent(
                            String(inst.location.lng)
                          )}&radius=25`}
                          className="bc-btn-secondary !min-h-[42px] !text-[14px]"
                        >
                          View reported stock nearby
                        </Link>
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${inst.location.lat}&mlon=${inst.location.lng}#map=15/${inst.location.lat}/${inst.location.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#BE2142] hover:underline"
                        >
                          OpenStreetMap
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ))}

            {(matchedDistrict || nextStepKm !== null) && (
              <div className="bc-card flex flex-wrap items-center justify-between gap-3 bg-[#FCFBF9] p-4">
                <p className="text-[14px] text-[#526074]">
                  {matchedDistrict
                    ? `Showing ${matchedDistrict.name} district only. Expand outward to see neighboring districts.`
                    : `Showing centres within ${radiusKm} km. Expand radius to include more districts.`}
                </p>
                <div className="flex flex-wrap gap-2">
                  {matchedDistrict && (
                    <Link
                      href={expandAllDistrictsHref}
                      className="bc-btn-primary !min-h-[40px] !px-4 !text-[13px]"
                    >
                      Include neighboring districts
                    </Link>
                  )}
                  {nextStepKm !== null && (
                    <Link
                      href={`${clearRadiusHref}${clearRadiusHref.includes("?") ? "&" : "?"}radius=${nextStepKm}`}
                      className="bc-btn-secondary !min-h-[40px] !px-4 !text-[13px]"
                    >
                      Expand to {nextStepKm} km
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* All 31 Karnataka districts coverage index (zero invented centres) */}
        <details className="mt-8 bc-card bg-white p-5">
          <summary className="cursor-pointer text-[15px] font-bold text-[#19283E]">
            District-wise coverage across all 31 Karnataka districts (
            {new Set(allVerifiedAllDistricts.map((i) => i.district)).size} with
            verified centres ·{" "}
            {KARNATAKA_DISTRICTS.length -
              new Set(
                allVerifiedAllDistricts
                  .map((i) => i.district)
                  .filter((name) =>
                    KARNATAKA_DISTRICTS.some(
                      (kd) => kd.name.toLowerCase() === name.toLowerCase()
                    )
                  )
              ).size}{" "}
            awaiting onboarding)
          </summary>
          <p className="mt-2 text-[13px] text-[#526074]">
            Only verified centres actually present in this database are counted
            below — no centres or stock are invented. Click any district to
            filter or check official e-RaktKosh listings.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {KARNATAKA_DISTRICTS.map((d) => {
              const count = allVerifiedAllDistricts.filter(
                (i) => i.district.toLowerCase() === d.name.toLowerCase()
              ).length;
              return (
                <Link
                  key={d.name}
                  href={`/blood-banks?district=${encodeURIComponent(d.name)}`}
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
                    {count > 0 ? `${count} verified` : "0 yet"}
                  </span>
                </Link>
              );
            })}
          </div>
        </details>

        <p className="mt-6 rounded-xl border border-[#E5E0D8] bg-[#FCFBF9] px-4 py-3 text-[13px] text-[#526074]">
          <strong className="text-[#19283E]">Data scope:</strong> BloodConnect
          is not integrated live with e-RaktKosh. Blood-component stock (PRBC,
          platelets, FFP) and donation camp schedules are not yet stored here.
          For statewide directory lookup, component stock, and upcoming camps,
          visit the official portal at{" "}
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
            Operate a licensed hospital or blood bank in Karnataka?
          </h2>
          <p className="mt-1.5 text-[15px] text-[#526074]">
            Register your facility for verification. Stock publishing and clinical
            verification stay disabled until an administrator approves your
            submitted details.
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
