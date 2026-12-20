import { getSessionUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata = { title: "Privacy Notice" };

export default async function PrivacyPage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-10 md:py-14">
        <article className="max-w-3xl space-y-5">
          <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            Privacy notice
          </h1>
          <p className="text-[15px] text-[#526074]">
            BloodConnect minimizes personal and health information. This pilot
            policy outlines how data is handled in the prototype; formal legal
            review, retention schedules, and deletion workflows are required
            before admitting real users.
          </p>
          <div className="bc-card space-y-4 p-6 text-[15px] text-[#526074]">
            <div>
              <h2 className="text-[17px] font-bold text-[#19283E]">
                Consent-based contact sharing
              </h2>
              <p className="mt-1">
                Donor phone numbers and emails are never returned to requesters
                before acceptance. Requesters see contact details only while the
                request remains open; closure or expiry revokes access.
              </p>
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[#19283E]">
                Private location coordinates
              </h2>
              <p className="mt-1">
                Donor home coordinates are used solely on the server for
                distance filtering (5, 10, and 25 km) and are never displayed to
                requesters or other donors.
              </p>
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[#19283E]">
                Certificates and achievements
              </h2>
              <p className="mt-1">
                PDF verification certificates include only name, facility, date,
                status, and unique certificate ID — no medical or screening
                details. Achievements stay private by default.
              </p>
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[#19283E]">
                Consent withdrawal and deletion
              </h2>
              <p className="mt-1">
                Donors can pause availability, opt out of alerts, or revoke
                location consent from their dashboard at any time.
              </p>
            </div>
          </div>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
