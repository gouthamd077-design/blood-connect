import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboardPathForRole, getSessionUser } from "@/lib/auth/session";
import { isGoogleAuthConfigured } from "@/lib/env";
import { BloodConnectLogo } from "@/components/Logo";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; role?: string }>;
}) {
  const user = await getSessionUser();
  if (user) {
    redirect(
      user.onboardingComplete
        ? getDashboardPathForRole(user.role)
        : "/onboarding"
    );
  }

  const sp = await searchParams;
  const googleEnabled = isGoogleAuthConfigured();
  const roleHintMap: Record<string, string> = {
    donor: "Donor Login",
    patient: "Patient / Requester Login",
    hospital: "Hospital Login",
    blood_bank: "Blood Bank Login",
    admin: "Admin / Owner Login",
  };
  const roleLabel = sp.role ? roleHintMap[sp.role.toLowerCase()] : undefined;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7F5F2] px-5 py-8 md:py-12">
      <div className="w-full max-w-[1040px]">
        {/* Mobile header logo */}
        <div className="mb-6 flex items-center justify-between lg:hidden">
          <BloodConnectLogo href="/" />
          <Link
            href="/find-blood"
            className="text-[14px] font-semibold text-[#BE2142] hover:underline"
          >
            Find blood
          </Link>
        </div>

        {/* Split Panel: two columns at >= 1024px, photo removed below 768px/lg */}
        <div className="bc-card-elevated overflow-hidden bg-white lg:grid lg:grid-cols-[1.02fr_1fr]">
          {/* Left quiet brand panel (desktop >= 1024px) */}
          <div className="hidden lg:flex lg:flex-col lg:justify-between bg-[#FCF6F5] p-10 border-r border-[#F0E6E4]">
            <div>
              <BloodConnectLogo href="/" />
              <p className="mt-7 text-[32px] font-extrabold leading-[1.18] tracking-[-0.02em] text-[#19283E]">
                Every drop counts.
                <br />
                <span className="text-[#BE2142]">Every life matters.</span>
              </p>

              <div className="relative mt-7 overflow-hidden rounded-2xl border border-[#EFE3E1] bg-[#EFECE6] aspect-[4/3]">
                <Image
                  src="/images/nurse-hero.jpg"
                  alt="Smiling nurse in teal scrubs holding a blood unit bag"
                  fill
                  priority
                  sizes="440px"
                  className="object-cover object-top"
                />
              </div>
            </div>

            <p className="mt-6 text-[14px] leading-[1.55] text-[#526074]">
              Follow your requests and manage when you are available to help.
            </p>
          </div>

          {/* Right form column */}
          <div className="flex flex-col justify-center px-6 py-9 sm:px-10 lg:px-12 lg:py-12">
            {roleLabel && (
              <div className="mx-auto mb-3 w-full max-w-[400px]">
                <span className="inline-flex rounded-full bg-[#FFF1F2] px-3 py-1 text-[12px] font-bold text-[#C8102E]">
                  {roleLabel}
                </span>
              </div>
            )}
            <LoginForm googleEnabled={googleEnabled} nextPath={sp.next ?? ""} />
          </div>
        </div>

        <p className="mt-5 text-center text-[13px] text-[#526074]">
          <Link href="/" className="hover:text-[#19283E] hover:underline">
            ← Back to homepage
          </Link>
          <span className="mx-2.5 text-[#D0C9BE]">•</span>
          <span className="font-medium text-[#751D29]">
            Need urgent care? Contact your hospital directly.
          </span>
        </p>
      </div>
    </main>
  );
}
