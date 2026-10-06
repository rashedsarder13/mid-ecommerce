import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { NumberInputGuard } from "@/components/providers/NumberInputGuard";
import { BRAND } from "@/lib/brand";
import { SITE_NAME, siteOrigin } from "@/lib/seo";

const bodyFont = Plus_Jakarta_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

// Variable font; the optical-size axis keeps large headings crisp and high-contrast.
const displayFont = Fraunces({
  variable: "--font-display",
  axes: ["opsz"],
  subsets: ["latin"],
});

// Icons and the Open Graph image come from the file conventions in this folder
// (icon.svg, favicon.ico, apple-icon.tsx, opengraph-image.tsx) — do not set `icons` or
// `openGraph.images` here, or those files are ignored.
export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: { default: BRAND.title, template: `%s — ${BRAND.name}` },
  description: BRAND.description,
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_BD" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#2f3c8f",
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
