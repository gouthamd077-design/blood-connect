import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { BloodConnectLogo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-[#E5E0D8] bg-white">
      <div className="bc-container py-12">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <BloodConnectLogo href="/" size="sm" />
            <p className="mt-3 max-w-sm text-[15px] text-[#526074]">
              One coordination platform for families, voluntary donors, hospitals,
              and blood banks in Mandya, Karnataka.
            </p>
            <div className="mt-4 inline-flex items-start gap-2 rounded-xl bg-[#F6E4E6] px-3.5 py-2.5 text-[13px] font-medium text-[#751D29]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Need urgent care? Contact your hospital directly or call emergency
                services. BloodConnect does not replace medical screening or
                guarantee supply.
              </span>
            </div>
          </div>

          <div>
            <h2 className="text-[14px] font-semibold uppercase tracking-wide text-[#526074]">
              Platform
            </h2>
            <ul className="mt-3 space-y-2 text-[15px]">
              <li>
                <Link href="/find-blood" className="text-[#19283E] hover:text-[#BE2142]">
                  Find blood
                </Link>
              </li>
              <li>
                <Link href="/blood-banks" className="text-[#19283E] hover:text-[#BE2142]">
                  Nearby blood banks
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" className="text-[#19283E] hover:text-[#BE2142]">
                  How it works
                </Link>
              </li>
              <li>
                <Link href="/eligibility" className="text-[#19283E] hover:text-[#BE2142]">
                  Eligibility & pre-check
                </Link>
              </li>
              <li>
                <Link href="/awareness" className="text-[#19283E] hover:text-[#BE2142]">
                  Donor awareness
                </Link>
              </li>
              <li>
                <a
                  href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#19283E] hover:text-[#BE2142]"
                >
                  e-RaktKosh (official fallback)
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-[14px] font-semibold uppercase tracking-wide text-[#526074]">
              Governance & Help
            </h2>
            <ul className="mt-3 space-y-2 text-[15px]">
              <li>
                <Link href="/about" className="text-[#19283E] hover:text-[#BE2142]">
                  About this pilot
                </Link>
              </li>
              <li>
                <Link href="/faq" className="text-[#19283E] hover:text-[#BE2142]">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-[#19283E] hover:text-[#BE2142]">
                  Contact & reporting
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="text-[#19283E] hover:text-[#BE2142]">
                  Privacy notice
                </Link>
              </li>
              <li>
                <Link href="/terms" className="text-[#19283E] hover:text-[#BE2142]">
                  Terms of use
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-[#E5E0D8] pt-6 text-[13px] text-[#526074] sm:flex-row sm:items-center sm:justify-between">
          <p>BloodConnect • Mandya, Karnataka pilot coordination prototype</p>
          <p>
            Medical screening, compatibility testing, and transfusion remain the
            responsibility of licensed healthcare facilities.
          </p>
        </div>
      </div>
    </footer>
  );
}
