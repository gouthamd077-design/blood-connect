import { redirect } from "next/navigation";
import { getDashboardPathForRole, getSessionUser } from "@/lib/auth/session";
import { BloodConnectLogo } from "@/components/Logo";
import { RegisterForm } from "@/components/RegisterForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create Account" };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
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

  return (
    <main className="min-h-screen bg-[#F7F5F2] px-5 py-8 md:py-12">
      <div className="mx-auto max-w-[740px]">
        <div className="mb-6 flex items-center justify-between">
          <BloodConnectLogo href="/" />
        </div>
        <RegisterForm initialRole={sp.role} />
      </div>
    </main>
  );
}
