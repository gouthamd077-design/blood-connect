import { getSessionUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata = { title: "Terms of Use" };

export default async function TermsPage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-10 md:py-14">
        <article className="max-w-3xl space-y-5">
          <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            Terms of use
          </h1>
          <div className="bc-card space-y-4 p-6 text-[15px] text-[#526074]">
            <div>
              <h2 className="text-[17px] font-bold text-[#19283E]">
                Coordination support only
              </h2>
              <p className="mt-1">
                BloodConnect helps organize requests, responses, and reported
                stock information. It does not guarantee blood availability,
                match response times, or medical suitability.
              </p>
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[#19283E]">
                Medical responsibility
              </h2>
              <p className="mt-1">
                Donor eligibility screening, cross-matching, collection, storage,
                and transfusion remain strictly the responsibility of licensed
                hospitals and blood banks.
              </p>
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[#19283E]">
                Accurate reporting
              </h2>
              <p className="mt-1">
                Institutions must publish only verified current stock counts and
                may be suspended by an administrator for misuse or inaccurate
                reporting.
              </p>
            </div>
          </div>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
