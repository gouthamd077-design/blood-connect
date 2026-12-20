import { getSessionUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ContactForm } from "@/components/ContactForm";

export const metadata = { title: "Contact" };

export default async function ContactPage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-10 md:py-14">
        <div className="max-w-2xl">
          <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            Contact & reporting
          </h1>
          <p className="mt-2 text-[16px] text-[#526074]">
            Report outdated stock entries, suspected misuse, or share feedback
            with the Mandya pilot team. For urgent medical needs, contact your
            hospital directly.
          </p>
          <div className="mt-7">
            <ContactForm />
          </div>
          <p className="mt-6 text-[13px] text-[#526074]">
            Pilot support contact placeholder: configure an official monitored
            support address and helpline before public launch.
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
