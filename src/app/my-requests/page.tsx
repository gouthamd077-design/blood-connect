import Link from "next/link";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { MyRequestsClient } from "@/components/MyRequestsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Requests" };

export default async function MyRequestsPage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <>
        <SiteHeader user={null} />
        <main id="main-content" className="bc-container flex-1 py-14 text-center">
          <div className="mx-auto max-w-md bc-card bg-white p-8 space-y-4">
            <h1 className="text-[24px] font-extrabold text-[#0F172A]">
              Track Your Blood Requests
            </h1>
            <p className="text-[14px] text-[#64748B]">
              Sign in to view your active, pending, completed, and cancelled blood
              requests. Public blood bank search stays available without signing in.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/login?next=/my-requests" className="bc-btn-primary">
                Sign In
              </Link>
              <Link href="/blood-banks" className="bc-btn-neutral">
                Search Blood Banks
              </Link>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const store = getStore();
  const all = await store.listBloodRequests();
  const mine =
    user.role === "admin"
      ? all
      : all.filter((r) => r.requesterUid === user.uid);

  const enriched = await Promise.all(
    mine.map(async (r) => {
      const responses = await store.listResponsesForRequest(r.id);
      return {
        ...r,
        counts: {
          invited: responses.length,
          accepted: responses.filter((x) => x.status === "accepted").length,
          declined: responses.filter((x) => x.status === "declined").length,
        },
      };
    })
  );

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <MyRequestsClient requests={enriched} />
      </main>
      <SiteFooter />
    </>
  );
}
