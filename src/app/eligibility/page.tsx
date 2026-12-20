import { getSessionUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { EligibilityClient } from "@/components/EligibilityClient";

export const metadata = {
  title: "Eligibility & Bilingual Pre-check",
};

export default async function EligibilityPage() {
  const user = await getSessionUser();

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <div className="max-w-2xl mb-7">
          <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            Donor education & pre-check
          </h1>
          <p className="mt-2 text-[16px] text-[#526074]">
            Learn what to expect before donating, then answer the short bilingual
            questionnaire in English or Kannada. This preliminary check is
            separate from professional medical screening.
          </p>
        </div>

        <EligibilityClient />
      </main>
      <SiteFooter />
    </>
  );
}
