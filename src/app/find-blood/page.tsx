import { getSessionUser } from "@/lib/auth/session";
import { getBackendMode } from "@/lib/env";
import {
  MANDYA_CENTER,
  findDistrictByName,
  findPlaceByName,
  normalizeBloodGroup,
} from "@/lib/domain/blood";
import {
  countAvailableCompatibleDonors,
  queryPublicStock,
  summarizeVerifiedCentresFromOrigin,
} from "@/lib/services/stock-service";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { FindBloodClient } from "@/components/FindBloodClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Find Blood",
};

export default async function FindBloodPage({
  searchParams,
}: {
  searchParams: Promise<{
    group?: string;
    radius?: string;
    district?: string;
    lat?: string;
    lng?: string;
    place?: string;
  }>;
}) {
  const sp = await searchParams;
  const initialGroup = sp.group ? normalizeBloodGroup(sp.group) : null;
  const matchedDistrict = sp.district ? findDistrictByName(sp.district) : null;

  const parsedRadius = sp.radius ? Number(sp.radius) : 25;
  const initialRadiusKm =
    Number.isFinite(parsedRadius) && parsedRadius > 0 ? parsedRadius : 25;

  let initialOrigin = MANDYA_CENTER;
  if (sp.lat && sp.lng) {
    const lat = Number(sp.lat);
    const lng = Number(sp.lng);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180
    ) {
      initialOrigin = { lat, lng };
    }
  } else if (sp.place) {
    const matched = findPlaceByName(sp.place);
    if (matched) initialOrigin = { lat: matched.lat, lng: matched.lng };
  } else if (matchedDistrict) {
    initialOrigin = { lat: matchedDistrict.lat, lng: matchedDistrict.lng };
  }

  const [user, initialResults, summary, initialDonorCount] = await Promise.all([
    getSessionUser(),
    queryPublicStock({
      bloodGroup: initialGroup,
      origin: initialOrigin,
      maxDistanceKm: initialRadiusKm,
      district: matchedDistrict?.name ?? null,
      sortBy: "distance",
    }),
    summarizeVerifiedCentresFromOrigin(
      initialOrigin,
      initialRadiusKm,
      matchedDistrict?.name ?? null
    ),
    countAvailableCompatibleDonors({
      origin: initialOrigin,
      maxDistanceKm: initialRadiusKm,
      bloodGroup: initialGroup,
    }),
  ]);

  const canCreateRequest =
    user &&
    (user.role === "patient" ||
      user.role === "admin" ||
      ((user.role === "hospital" || user.role === "blood_bank") &&
        user.institutionStatus === "verified"));

  const actionHref = canCreateRequest
    ? user.role === "hospital" || user.role === "blood_bank"
      ? "/dashboard/institution"
      : "/dashboard/patient"
    : user?.role === "donor"
      ? "/dashboard/donor"
      : "/login?next=/find-blood";

  const actionLabel = canCreateRequest
    ? "Create blood request"
    : user?.role === "donor"
      ? "Open donor dashboard"
      : "Sign in to request blood";

  const centresInRange = new Set(initialResults.map((r) => r.institutionId)).size;

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <FindBloodClient
          initialGroup={initialGroup ?? ""}
          initialDistrict={matchedDistrict?.name ?? ""}
          initialRadiusKm={initialRadiusKm}
          initialOrigin={initialOrigin}
          initialResults={initialResults}
          initialTotalVerifiedCentres={summary.totalVerifiedCentres}
          initialNearestOutside={
            centresInRange === 0 ? summary.nearestCentre : null
          }
          initialNextOutside={summary.nextOutsideCentre}
          initialDistrictBreakdown={summary.districtBreakdown}
          initialDonorCount={initialDonorCount}
          actionHref={actionHref}
          actionLabel={actionLabel}
          isDemoMode={getBackendMode() === "demo"}
        />
      </main>
      <SiteFooter />
    </>
  );
}
