import Link from "next/link";
import { CheckCircle2, Clock, Radio, ShieldCheck, UserCheck } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata = { title: "How It Works" };

const STEPS = [
  {
    icon: Clock,
    title: "1. Check reported stock immediately",
    body: "Anyone can check reported stock for all eight blood groups around Mandya before signing in. Each entry shows its timestamp and whether stock is fresh, outdated, unavailable (0), or unreported.",
  },
  {
    icon: Radio,
    title: "2. Raise one tracked request",
    body: "A patient or caregiver submits blood group, unit count, hospital pin, date, and urgency. BloodConnect checks active requests for suspected duplicates and assigns one stable request ID.",
  },
  {
    icon: UserCheck,
    title: "3. Staged matching (5 → 10 → 25 km)",
    body: "Eligible opted-in donors with recently confirmed availability (within 24 hours) are invited starting at 5 km. If acceptances stay below requested units, matching expands to 10 km and then 25 km. Each donor is invited at most once per request.",
  },
  {
    icon: ShieldCheck,
    title: "4. Consent-based contact release",
    body: "Donors can decline privately. Before accepting, they see exactly which details will be shared and with whom. Home coordinates are never exposed to requesters.",
  },
  {
    icon: CheckCircle2,
    title: "5. Hospital confirms & stops alerts",
    body: "Accepting a request does not fulfil it. Only a verified hospital or blood bank confirms suitability and supply. Once fulfilled, cancelled, or expired, alerts stop and contact access ends.",
  },
];

export default async function HowItWorksPage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-10 md:py-14">
        <div className="max-w-2xl">
          <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            How BloodConnect coordinates requests
          </h1>
          <p className="mt-3 text-[16px] text-[#526074]">
            A single structured workflow designed to reduce scattered phone
            calls, outdated messages, and repeated requests across Mandya.
          </p>
        </div>

        <div className="mt-9 space-y-4 max-w-3xl">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.title} className="bc-card flex gap-4 p-6">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FAE8EC] text-[#BE2142]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-[18px] font-bold text-[#19283E]">
                    {s.title}
                  </h2>
                  <p className="mt-1.5 text-[15px] text-[#526074]">{s.body}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/find-blood" className="bc-btn-primary">
            Find blood
          </Link>
          <Link href="/eligibility" className="bc-btn-secondary">
            Check donor eligibility
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
