import { getSessionUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata = { title: "FAQ" };

const FAQS = [
  {
    q: "Do I need an account to check reported blood stock?",
    a: "No. Anyone can visit Find blood or the homepage to view reported stock from verified Mandya centres along with timestamps.",
  },
  {
    q: "Why are some stock rows labelled Outdated or Unreported?",
    a: "BloodConnect never hides stale or missing data. If a verified centre has not updated a blood group within the freshness window, it is flagged as outdated; if no number has been submitted yet, it is labelled unreported.",
  },
  {
    q: "What happens if my request is flagged as a suspected duplicate?",
    a: "Active requests matching the same requester, hospital, group, units, date, and proximity are held in Review pending so duplicate alerts do not flood donors. You can reopen your existing request, or submit it for quick administrator review if it is a separate genuine emergency.",
  },
  {
    q: "When does a requester see a donor's phone number?",
    a: "Only after the donor explicitly accepts the invitation and consents to contact sharing. Home coordinates are never shared, and contact details are hidden again once the request is fulfilled, cancelled, or expired.",
  },
  {
    q: "Can a newly registered hospital immediately edit blood stock?",
    a: "No. Every hospital and blood bank starts in Pending verification. Stock publishing and clinical donation verification are blocked on the server until an administrator approves the institution.",
  },
  {
    q: "When do donation badges and PDF certificates unlock?",
    a: "Only after authorized staff verify a donation record. Pending or rejected records earn no badge. Each verified donation issues exactly one PDF certificate without medical details, counting toward 1, 3, 5, and 10 donation milestones.",
  },
];

export default async function FaqPage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-10 md:py-14">
        <div className="max-w-3xl">
          <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            Frequently asked questions
          </h1>
          <div className="mt-8 space-y-3">
            {FAQS.map((item) => (
              <details
                key={item.q}
                className="bc-card group p-5 [&_summary::-webkit-details-marker]:hidden"
              >
                <summary className="flex cursor-pointer items-center justify-between gap-4 text-[17px] font-semibold text-[#19283E]">
                  <span>{item.q}</span>
                  <span className="text-[20px] font-normal text-[#BE2142] transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-[15px] leading-[1.6] text-[#526074]">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
