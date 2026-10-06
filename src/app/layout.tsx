import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { NumberInputGuard } from "@/components/providers/NumberInputGuard";
import { SITE_NAME, siteOrigin } from "@/lib/seo";

const bodyFont = Inter({
  variable: "--font-body",
  subsets: ["latin"],
});

const displayFont = Poppins({
  variable: "--font-display",
  weight: ["500", "600", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: { default: "WEAVER'S — The Artist of Yarn", template: "%s — WEAVER'S" },
  description:
    "Premium merino, cotton, acrylic and chunky yarns for knitters and crocheters across Bangladesh. Cash on delivery, nationwide shipping.",
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_BD", images: [{ url: "/logo.png" }] },
  twitter: { card: "summary_large_image" },
  icons: {
    icon: "/icon.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <div className="ambient-pattern" aria-hidden="true" />
        <NumberInputGuard />
        <div className="app-shell flex flex-col min-h-full flex-1">{children}</div>
      </body>
    </html>
  );
}
