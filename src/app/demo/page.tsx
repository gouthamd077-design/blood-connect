import { getSessionUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { MandyaDemoClient } from "@/components/MandyaDemoClient";
import type { DemoRole } from "@/lib/demo/mandya-demo";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Interactive Mandya Demo — BloodConnect",
};

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; step?: string }>;
}) {
  const [user, sp] = await Promise.all([getSessionUser(), searchParams]);
  const validRoles: DemoRole[] = ["requester", "donor", "hospital", "blood_bank"];
  const initialRole = validRoles.includes(sp.role as DemoRole)
    ? (sp.role as DemoRole)
    : undefined;
  const stepNum = Number(sp.step);
  const initialStep =
    stepNum >= 1 && stepNum <= 6 ? (stepNum as 1 | 2 | 3 | 4 | 5 | 6) : undefined;

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-6 md:py-8">
        <MandyaDemoClient initialRole={initialRole} initialStep={initialStep} />
      </main>
      <SiteFooter />
    </>
  );
}
