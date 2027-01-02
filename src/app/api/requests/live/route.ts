import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import {
  decodeBloodGroupParam,
  getBloodComponentLabel,
  haversineKm,
  resolveDistrictForPlace,
} from "@/lib/domain/blood";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const groupParam = decodeBloodGroupParam(searchParams.get("group"));
  const componentParam = (searchParams.get("component") ?? "").trim();
  const urgencyParam = (searchParams.get("urgency") ?? "").trim().toLowerCase();
  const districtParam = (searchParams.get("district") ?? "").trim().toLowerCase();
  const stateParam = (searchParams.get("state") ?? "").trim().toLowerCase();
  const radiusRaw = Number(searchParams.get("radius") ?? "");
  const radiusKm = Number.isFinite(radiusRaw) && radiusRaw > 0 ? radiusRaw : null;
  const latRaw = searchParams.get("lat");
  const lngRaw = searchParams.get("lng");
  const sort = searchParams.get("sort") === "recent" ? "recent" : "nearest";

  const [user, allRequests] = await Promise.all([
    getSessionUser(),
    getStore().listBloodRequests(),
  ]);

  const store = getStore();
  let origin: { lat: number; lng: number } | null = null;
  if (latRaw && lngRaw) {
    const lat = Number(latRaw);
    const lng = Number(lngRaw);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      origin = { lat, lng };
    }
  } else if (user) {
    const dp = await store.getDonorProfile(user.uid);
    if (dp) origin = dp.location;
  }

  const myResponses = user ? await store.listResponsesForDonor(user.uid) : [];
  const respByReq = new Map(myResponses.map((r) => [r.requestId, r]));

  // Only active hospital-verified requests (exclude fulfilled, cancelled, expired, rejected, pending)
  const active = allRequests.filter(
    (r) => r.status === "matching" || r.status === "in_progress"
  );

  const items = await Promise.all(
    active.map(async (r) => {
      const responses = await store.listResponsesForRequest(r.id);
      const district = resolveDistrictForPlace(r.locality, r.locality);
      const distanceKm = origin
        ? Number(haversineKm(origin, r.location).toFixed(1))
        : null;
      const myResp = respByReq.get(r.id);
      const isOwnRequest = Boolean(user && r.requesterUid === user.uid);
      const isAccepted =
        myResp?.status === "accepted" || myResp?.status === "on_the_way";

      return {
        id: r.id,
        bloodGroup: r.bloodGroup,
        bloodGroupUnknown: Boolean(r.bloodGroupUnknown),
        bloodComponent: r.bloodComponent ?? "whole_blood",
        bloodComponentLabel: getBloodComponentLabel(
          r.bloodComponent,
          r.bloodComponentOther
        ),
        urgency: r.urgency,
        hospitalName: r.hospitalName,
        locality: r.locality,
        district,
        state: "Karnataka",
        hospitalVerified: Boolean(r.hospitalVerifiedAt || r.status === "matching" || r.status === "in_progress"),
        hospitalVerifiedByName: r.hospitalVerifiedByName ?? null,
        unitsRequired: r.unitsRequested,
        // Strictly hospital-confirmed donations only — never counts mere acceptance!
        unitsDonated: 0,
        acceptedCount: responses.filter(
          (x) => x.status === "accepted" || x.status === "on_the_way"
        ).length,
        neededByDate: r.neededByDate,
        createdAt: r.createdAt,
        distanceKm,
        isOwnRequest,
        myResponseStatus: myResp?.status ?? null,
        // Consented contact unlocked strictly to accepting donor while request is active
        authorisedContact: isAccepted
          ? { name: r.requesterName, phone: r.contactPhone }
          : null,
      };
    })
  );

  const filtered = items.filter((item) => {
    if (groupParam && item.bloodGroup !== groupParam) return false;
    if (componentParam && item.bloodComponent !== componentParam) return false;
    if (urgencyParam && item.urgency.toLowerCase() !== urgencyParam) return false;
    if (districtParam && !item.district.toLowerCase().includes(districtParam)) return false;
    if (stateParam && item.state.toLowerCase() !== stateParam) return false;
    if (radiusKm !== null && item.distanceKm !== null && item.distanceKm > radiusKm) {
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sort === "recent") {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    if (a.distanceKm !== null && b.distanceKm !== null) {
      return a.distanceKm - b.distanceKm;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return NextResponse.json(
    {
      ok: true,
      requests: filtered,
      hasLocation: Boolean(origin),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
