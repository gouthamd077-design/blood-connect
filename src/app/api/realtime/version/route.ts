import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Lightweight shared database change-fingerprint endpoint for real-time two-way sync.
 * Returns only non-sensitive version tokens (counts + latest timestamps) so connected
 * accounts refresh automatically whenever donors, requests, responses, stock, or
 * notifications change — without weakening Supabase RLS or exposing raw tables.
 */
export async function GET() {
  const [user, store] = await Promise.all([getSessionUser(), Promise.resolve(getStore())]);
  const [donors, requests, stock] = await Promise.all([
    store.listDonorProfiles(),
    store.listBloodRequests(),
    store.listAllStock(),
  ]);

  let donorStamp = `${donors.length}`;
  let donorMax = "";
  for (const d of donors) {
    if (d.updatedAt > donorMax) donorMax = d.updatedAt;
  }
  const activeDonorCount = donors.filter(
    (d) => d.available && !d.pausedByDonor && d.locationConsent
  ).length;
  donorStamp = `${donors.length}:${activeDonorCount}:${donorMax}`;

  let reqMax = "";
  for (const r of requests) {
    if (r.updatedAt > reqMax) reqMax = r.updatedAt;
  }
  const reqStamp = `${requests.length}:${reqMax}`;

  let stockMax = "";
  for (const s of stock) {
    if (s.lastUpdatedAt && s.lastUpdatedAt > stockMax) stockMax = s.lastUpdatedAt;
  }
  const stockStamp = `${stock.length}:${stockMax}`;

  let notifStamp = "anon";
  let responseStamp = "anon";
  if (user) {
    const [notifs, responses] = await Promise.all([
      store.listNotificationsForUser(user.uid),
      user.role === "donor"
        ? store.listResponsesForDonor(user.uid)
        : Promise.resolve([]),
    ]);
    const unread = notifs.filter((n) => !n.read && !n.stopped).length;
    const latestNotif = notifs[0]?.createdAt ?? "";
    notifStamp = `${notifs.length}:${unread}:${latestNotif}`;
    const latestResp = responses.reduce(
      (acc, r) => ((r.respondedAt ?? r.invitedAt) > acc ? (r.respondedAt ?? r.invitedAt) : acc),
      ""
    );
    responseStamp = `${responses.length}:${latestResp}`;
  }

  return NextResponse.json(
    {
      ok: true,
      versions: {
        donors: donorStamp,
        requests: reqStamp,
        stock: stockStamp,
        notifications: notifStamp,
        responses: responseStamp,
      },
      checkedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
