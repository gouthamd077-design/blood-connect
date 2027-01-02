import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Donate Blood — BloodConnect",
};

export default async function DonateBloodPage() {
  const user = await getSessionUser();

  if (user) {
    const store = getStore();
    const donorProfile = await store.getDonorProfile(user.uid);
    // Step 4: Existing registered donors go straight to their Donor Dashboard.
    if (donorProfile) {
      redirect("/dashboard/donor");
    }
  }

  // Step 1: First-time donors start with the voice-assisted eligibility questionnaire.
  redirect("/eligibility");
}
