import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  Map,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { OGD_SOURCE_META } from "@/lib/db/ogd-directory";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-dynamic";
export const metadata = { title: "Explore BloodConnect" };

const ITEMS = [
  {
    href: "/blood-banks",
    title: "Blood Bank Directory",
    desc: `Browse ${OGD_SOURCE_META.retainedCount.toLocaleString("en-IN")} directory entries across ${OGD_SOURCE_META.statesCount} Indian States & UTs plus pilot partner stock.`,
    Icon: Building2,
    tone: "bg-[#FEF2F2] text-[#DC2626]",
  },
  {
    href: "/find-blood",
    title: "Expanding-Radius Map Search",
    desc: "Locate nearby centres ranked closest first with 5 → 10 → 25 → 600 km expansion.",
    Icon: Map,
    tone: "bg-[#EFF6FF] text-[#2563EB]",
  },
  {
    href: "/camps",
    title: "Blood Donation Camps",
    desc: "Discover verified upcoming donation drives and check official e-RaktKosh schedules.",
    Icon: Calendar,
    tone: "bg-[#F0FDF4] text-[#16A34A]",
  },
  {
    href: "/eligibility",
    title: "Eligibility Criteria Check",
    desc: "Complete the preliminary English/Kannada check required before applying to donate.",
    Icon: ShieldCheck,
    tone: "bg-[#FFFBEB] text-[#D97706]",
  },
  {
    href: "/awareness",
    title: "Blood Donation Information",
    desc: "Learn about blood groups, component rules (PRBC, Platelets, FFP), and safe donation intervals.",
    Icon: BookOpen,
    tone: "bg-[#F5F3FF] text-[#7C3AED]",
  },
  {
    href: "/how-it-works",
    title: "How BloodConnect Works",
    desc: "See how hospital verification, hybrid stock search, and dynamic donor matching work.",
    Icon: Sparkles,
    tone: "bg-[#F1F5F9] text-[#0F172A]",
  },
];

export default async function ExplorePage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <div className="max-w-2xl">
          <h1 className="text-[30px] font-extrabold tracking-[-0.025em] text-[#0F172A] md:text-[38px]">
            Explore
          </h1>
          <p className="mt-1.5 text-[15px] text-[#64748B]">
            Quick access to Blood Banks, Donation Camps, Eligibility Pre-Check,
            and Blood Donation Information.
          </p>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ITEMS.map(({ href, title, desc, Icon, tone }) => (
            <Link
              key={href}
              href={href}
              className="group bc-card flex flex-col justify-between bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-[#DC2626] hover:shadow-md"
            >
              <div>
                <div className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl ${tone}`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-[18px] font-bold text-[#0F172A]">
                  {title}
                </h2>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[#64748B]">
                  {desc}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-[13px] font-bold text-[#DC2626] group-hover:underline">
                Open module
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
