import type { Metadata, Viewport } from "next";
import { Marcellus } from "next/font/google";
import "lenis/dist/lenis.css";
import "./globals.css";
import Header from "@/components/Header";
import SmoothScroll from "@/components/SmoothScroll";
import { INTRO_BOOT_SCRIPT } from "@/lib/intro";
import { Analytics } from "@vercel/analytics/next";

const marcellus = Marcellus({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-marcellus",
});

const title = "Samuel's World · 365 days around the sun";
const description = "It's Samuel's birthday. Find your place on his world and leave him a message.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title,
  description,
  openGraph: { title, description, type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = {
  themeColor: "#0B0A08",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-intro is set by the boot script before React loads, hence suppressHydrationWarning.
    <html lang="en" className={marcellus.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT_SCRIPT }} />
      </head>
      <body>
        {/* Shared by every page, so the music keeps playing between Home and Cake. */}
        <SmoothScroll />
        <Header />
        {children}
        <div className="grain" aria-hidden="true" />
        <Analytics />
      </body>
    </html>
  );
}
