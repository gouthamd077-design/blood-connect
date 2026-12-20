import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Kannada } from "next/font/google";
import { OfflineBanner } from "@/components/OfflineBanner";
import { getBackendMode } from "@/lib/env";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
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
    default: "BloodConnect — Mandya, Karnataka",
    template: "%s | BloodConnect",
  },
  description:
    "One place for families to request blood, follow donor responses, and check when nearby centres in Mandya last reported stock.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "BloodConnect",
  },
};

export const viewport: Viewport = {
  themeColor: "#BE2142",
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
      className={`${inter.variable} ${notoKannada.variable} h-full`}
    >
      <body className="flex min-h-full flex-col bg-[#F7F5F2] text-[#19283E] antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <OfflineBanner demoMode={demoMode} />
        {children}
      </body>
    </html>
  );
}
