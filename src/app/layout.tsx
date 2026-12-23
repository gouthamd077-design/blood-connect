import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Noto_Sans_Kannada } from "next/font/google";
import { OfflineBanner } from "@/components/OfflineBanner";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { getBackendMode } from "@/lib/env";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const notoKannada = Noto_Sans_Kannada({
  variable: "--font-kannada",
  subsets: ["kannada", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "BloodConnect — One Drop. One Connection. One Life Saved.",
    template: "%s | BloodConnect",
  },
  description:
    "BloodConnect connects patients with nearby blood donors, hospitals and blood banks through hospital-verified requests and an expanding-radius search system (5 km → 10 km → 25 km).",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "BloodConnect",
  },
};

export const viewport: Viewport = {
  themeColor: "#C8102E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const demoMode = getBackendMode() === "demo";

  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${notoKannada.variable} h-full`}
    >
      <body className="flex min-h-full flex-col bg-[#F8F9FC] text-[#172033] antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <OfflineBanner demoMode={demoMode} />
        <div className="flex flex-1 flex-col pb-[64px] lg:pb-0">{children}</div>
        <MobileBottomNav />
      </body>
    </html>
  );
}
