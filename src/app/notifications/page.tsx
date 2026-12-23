import Link from "next/link";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { NotificationsCenterClient } from "@/components/NotificationsCenterClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <>
        <SiteHeader user={null} />
        <main id="main-content" className="bc-container flex-1 py-14 text-center">
          <div className="mx-auto max-w-md bc-card bg-white p-8 space-y-4">
            <h1 className="text-[24px] font-extrabold text-[#0F172A]">
              Notification Centre
            </h1>
            <p className="text-[14px] text-[#64748B]">
              Sign in to view emergency requests, hospital verifications, donor
              responses, and weekly availability reminders.
            </p>
            <Link href="/login?next=/notifications" className="bc-btn-primary">
              Sign In
            </Link>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const items = await getStore().listNotificationsForUser(user.uid);
  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <NotificationsCenterClient initialItems={items} />
      </main>
      <SiteFooter />
    </>
  );
}
