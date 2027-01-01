import { getSessionUser } from "@/lib/auth/session";
import {
  OGD_SOURCE_META,
  OGD_STATES,
  findOgdStateByName,
  getCenterForOgdState,
} from "@/lib/db/ogd-directory";
import { getBackendMode } from "@/lib/env";
import {
  MANDYA_CENTER,
  findDistrictByName,
  findPlaceByName,
  normalizeBloodGroup,
} from "@/lib/domain/blood";
import {
  countAvailableCompatibleDonors,
  queryPublicDonors,
  queryPublicStock,
  queryUnmappedDirectoryCentres,
  summarizeVerifiedCentresFromOrigin,
} from "@/lib/services/stock-service";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { FindBloodClient } from "@/components/FindBloodClient";
import { FindBloodNearbyPanel } from "@/components/FindBloodNearbyPanel";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Find Blood",
};

export default async function FindBloodPage({
  searchParams,
}: {
  searchParams: Promise<{
    group?: string;
    state?: string;
    radius?: string;
    district?: string;
    lat?: string;
    lng?: string;
    place?: string;
  }>;
}) {
  const sp = await searchParams;
  const initialGroup = sp.group ? normalizeBloodGroup(sp.group) : null;
  const matchedState = sp.state ? findOgdStateByName(sp.state) : null;
  const isKarnatakaScope = !matchedState || matchedState === "Karnataka";
  const matchedKaDistrict = sp.district ? findDistrictByName(sp.district) : null;
  const effectiveDistrict = matchedKaDistrict?.name ?? (
    !isKarnatakaScope && sp.district?.trim() ? sp.district.trim() : null
  );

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
  } else if (matchedKaDistrict) {
    initialOrigin = { lat: matchedKaDistrict.lat, lng: matchedKaDistrict.lng };
  } else if (matchedState) {
    const stateCenter = getCenterForOgdState(matchedState);
    if (stateCenter) initialOrigin = stateCenter;
  }

  const user = await getSessionUser();
  const [initialResults, summary, initialDonorCount, initialPublicDonors] =
    await Promise.all([
      queryPublicStock({
        bloodGroup: initialGroup,
        origin: initialOrigin,
        maxDistanceKm: initialRadiusKm,
        state: matchedState,
        district: effectiveDistrict,
        includeHistoricDirectory: true,
        sortBy: "distance",
        maxCentres: 80,
      }),
      summarizeVerifiedCentresFromOrigin(
        initialOrigin,
        initialRadiusKm,
        effectiveDistrict,
        {
          stateFilter: matchedState,
          includeHistoricDirectory: true,
        }
      ),
      countAvailableCompatibleDonors({
        origin: initialOrigin,
        maxDistanceKm: initialRadiusKm,
        bloodGroup: initialGroup,
      }),
      queryPublicDonors({
        origin: initialOrigin,
        maxDistanceKm: initialRadiusKm,
        bloodGroup: initialGroup,
        excludeUid: user?.uid ?? null,
      }),
    ]);

  const initialUnmapped =
    matchedState || effectiveDistrict
      ? queryUnmappedDirectoryCentres({
          state: matchedState,
          district: effectiveDistrict,
          limit: 60,
        })
      : { total: 0, items: [] };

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

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12 space-y-10">
        <FindBloodNearbyPanel
          initialOrigin={initialOrigin}
          initialGroup={initialGroup ?? ""}
          initialRadiusKm={initialRadiusKm}
          initialDonors={initialPublicDonors}
          initialCentres={initialResults}
          isAuthenticated={Boolean(user)}
        />

        <div className="border-t border-[#E2E8F0] pt-8">
          <FindBloodClient
          initialGroup={initialGroup ?? ""}
          initialState={matchedState ?? ""}
          initialDistrict={effectiveDistrict ?? ""}
          initialRadiusKm={initialRadiusKm}
          initialOrigin={initialOrigin}
          initialResults={initialResults}
          initialCentresInRangeTotal={summary.centresInRangeTotal}
          initialTotalVerifiedCentres={summary.totalVerifiedCentres}
          initialTotalDirectoryCentres={summary.totalDirectoryCentres}
          initialNearestOutside={
            summary.centresInRangeTotal === 0 ? summary.nearestCentre : null
          }
          initialNextOutside={summary.nextOutsideCentre}
          initialDistrictBreakdown={summary.districtBreakdown}
          initialStateBreakdown={summary.stateBreakdown}
          initialUnmappedCount={initialUnmapped.total}
          initialUnmappedCentres={initialUnmapped.items}
          statesCatalog={OGD_STATES}
          historicSourceMeta={{
            name: OGD_SOURCE_META.name,
            snapshotDate: OGD_SOURCE_META.snapshotDate,
            retainedCount: OGD_SOURCE_META.retainedCount,
            statesCount: OGD_SOURCE_META.statesCount,
          }}
            initialDonorCount={initialDonorCount}
            actionHref={actionHref}
            actionLabel={actionLabel}
            isDemoMode={getBackendMode() === "demo"}
          />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
