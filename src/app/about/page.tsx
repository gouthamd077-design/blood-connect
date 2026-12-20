import { getSessionUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata = { title: "About" };

export default async function AboutPage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-10 md:py-14">
        <div className="max-w-3xl space-y-6">
          <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            About BloodConnect
          </h1>
          <p className="text-[16px] text-[#526074]">
            BloodConnect is a web coordination platform scoped for Mandya city
            and surrounding areas in Karnataka. It connects patients or their
            families, voluntary blood donors, hospitals, blood banks, and an
            oversight administrator under one clear workflow.
          </p>

          <div className="bc-card p-6 space-y-3">
            <h2 className="text-[20px] font-bold text-[#19283E]">
              Complementing public infrastructure
            </h2>
            <p className="text-[15px] text-[#526074]">
              National services such as India&apos;s e-RaktKosh portal remain the
              primary public blood stock directory. BloodConnect focuses on the
              coordination gap around individual requests: recently confirmed
              donor availability, duplicate-request flagging, staged radius
              expansion (5, 10, and 25 km), consent-based contact sharing, and
              stopping alerts immediately on closure.
            </p>
          </div>

          <div className="bc-card p-6 space-y-3">
            <h2 className="text-[20px] font-bold text-[#19283E]">
              Honest pilot scope
            </h2>
            <p className="text-[15px] text-[#526074]">
              This project was designed by students of the Department of
              Electronics &amp; Communication Engineering, P.E.S. College of
              Engineering, Mandya. In demo deployments, records shown are
              fictional simulated data. Clinical screening rules, red cell
              compatibility references, privacy retention policies, and partner
              verification require formal medical officer and institutional
              approval before real-world use.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
