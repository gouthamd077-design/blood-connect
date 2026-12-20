import Link from "next/link";
import { getSessionUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata = { title: "Donor Awareness" };

const FACTS = [
  {
    q: "How often can healthy adults donate whole blood?",
    kn: "ಆರೋಗ್ಯವಂತ ವಯಸ್ಕರು ಎಷ್ಟು ಬಾರಿ ಪೂರ್ಣ ರಕ್ತದಾನ ಮಾಡಬಹುದು?",
    a: "Pilot guidance uses a 90-day recovery interval after whole blood donation (confirm exact eligibility with the blood centre medical officer).",
  },
  {
    q: "Does registering or confirming availability mean I am medically cleared?",
    kn: "ನೋಂದಣಿ ಮಾಡಿದರೆ ವೈದ್ಯಕೀಯ ಅನುಮತಿ ದೊರೆತಂತೆಯೇ?",
    a: "No. Preliminary questions and availability confirmation only help coordinate communication. Haemoglobin testing, medical screening, and compatibility checks always happen at the hospital or blood bank.",
  },
  {
    q: "Will my phone number or home address be public?",
    kn: "ನನ್ನ ಫೋನ್ ಸಂಖ್ಯೆ ಅಥವಾ ಮನೆ ವಿಳಾಸ ಸಾರ್ವಜನಿಕವಾಗಿ ಕಾಣಿಸುತ್ತದೆಯೇ?",
    a: "Never. Your phone number and email are shared only after you explicitly accept a specific request, and access stops when the request closes. Home coordinates stay private.",
  },
  {
    q: "How do I prepare on the day of donation?",
    kn: "ರಕ್ತದಾನದ ದಿನ ಹೇಗೆ ಸಿದ್ಧವಾಗಬೇಕು?",
    a: "Eat a balanced meal within 4 hours before attending, drink plenty of water, sleep well the night before, and carry valid photo identification.",
  },
];

export default async function AwarenessPage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-10 md:py-14">
        <div className="max-w-2xl">
          <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            Donor awareness
          </h1>
          <p className="mt-3 text-[16px] text-[#526074]">
            Clear, voluntary blood donation information for Mandya residents in
            English and Kannada.
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {FACTS.map((f) => (
            <article key={f.q} className="bc-card p-6">
              <h2 className="text-[18px] font-bold text-[#19283E]">{f.q}</h2>
              <p className="bc-kannada mt-1 text-[14px] text-[#BE2142]">{f.kn}</p>
              <p className="mt-3 text-[15px] text-[#526074]">{f.a}</p>
            </article>
          ))}
        </div>

        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/eligibility" className="bc-btn-primary">
            Watch ~40s bilingual guide
          </Link>
          <Link href="/register?role=donor" className="bc-btn-secondary">
            Become a donor
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
