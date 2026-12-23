import Link from "next/link";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { getBackendMode } from "@/lib/env";
import { getCampsSupabaseClient } from "@/lib/services/camps-service";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ProfileClient } from "@/components/ProfileClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "User Profile" };

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <>
        <SiteHeader user={null} />
        <main id="main-content" className="bc-container flex-1 py-14 text-center">
          <div className="mx-auto max-w-md bc-card bg-white p-8 space-y-4">
            <h1 className="text-[24px] font-extrabold text-[#0F172A]">
              Your BloodConnect Profile
            </h1>
            <p className="text-[14px] text-[#64748B]">
              Sign in or create an account to manage your donor profile, blood
              requests, certificates, camp passes, and language preferences.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/login?next=/profile" className="bc-btn-primary">
                Sign In
              </Link>
              <Link href="/register" className="bc-btn-secondary">
                Create Account
              </Link>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const store = getStore();
  const [fullUser, donorProfile, certs, requests] = await Promise.all([
    store.getUserByUid(user.uid),
    store.getDonorProfile(user.uid),
    store.listCertificatesForDonor(user.uid),
    store.listBloodRequests(),
  ]);

  let savedBanks: Array<{ id: string; bank_name: string; district?: string; state?: string }> = [];
  let campRegistrations: Array<{ id: string; camp_id: string; qr_token: string; status: string }> = [];

  if (getBackendMode() === "supabase") {
    const sb = getCampsSupabaseClient();
    if (sb) {
      const [sbBanks, sbCamps] = await Promise.all([
        sb.from("bc_saved_banks").select("id, bank_name, district, state").eq("user_uid", user.uid),
        sb.from("bc_camp_registrations").select("id, camp_id, qr_token, status").eq("user_uid", user.uid),
      ]);
      savedBanks = sbBanks.data ?? [];
      campRegistrations = sbCamps.data ?? [];
    }
  }

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <ProfileClient
          user={user}
          phone={fullUser?.phone ?? ""}
          donorProfile={donorProfile}
          certificateCount={certs.length}
          requestCount={requests.filter((r) => r.requesterUid === user.uid).length}
          savedBanks={savedBanks}
          campRegistrations={campRegistrations}
        />
      </main>
      <SiteFooter />
    </>
  );
}
