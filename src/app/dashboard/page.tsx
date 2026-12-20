import { redirect } from "next/navigation";
import { getDashboardPathForRole, getSessionUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function DashboardRouterPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/dashboard");
  }
  if (!user.onboardingComplete) {
    redirect("/onboarding");
  }
  redirect(getDashboardPathForRole(user.role));
}
