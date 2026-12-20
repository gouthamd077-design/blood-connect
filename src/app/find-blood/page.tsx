import { getSessionUser } from "@/lib/auth/session";
import { normalizeBloodGroup } from "@/lib/domain/blood";
import { queryPublicStock } from "@/lib/services/stock-service";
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
  searchParams: Promise<{ group?: string }>;
}) {
  const sp = await searchParams;
  const initialGroup = sp.group ? normalizeBloodGroup(sp.group) : null;
  const [user, initialResults] = await Promise.all([
    getSessionUser(),
    queryPublicStock({ bloodGroup: initialGroup }),
  ]);

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <div className="max-w-2xl mb-7">
          <h1 className="text-[32px] font-extrabold leading-[1.2] tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            Find reported blood stock
          </h1>
          <p className="mt-2 text-[16px] text-[#526074]">
            Check stock reported by verified hospitals and blood banks around
            Mandya without creating an account. Every row shows its freshness
            state and last update time.
          </p>
        </div>

        <FindBloodClient
          initialGroup={initialGroup ?? ""}
          initialResults={initialResults}
        />
      </main>
      <SiteFooter />
    </>
  );
}
