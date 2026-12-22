import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { BRAND } from "@/content/en";
import { FunnelListener } from "@/components/FunnelListener";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { AUTH_BOOT_SCRIPT } from "@/lib/auth/boot";
import "./globals.css";

const inter = localFont({
  src: [
    { path: "./fonts/inter-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/inter-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

const fraunces = localFont({
  src: [
    { path: "./fonts/fraunces-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/fraunces-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-fraunces",
  display: "swap",
});

const description =
  "Gather the projects, articles, talks, tools and events you shared with your community. Every item links to the original, and you decide what becomes public.";
/**
 * Static metadata keeps marketing pages prerendered (no compute per visit on the free plan).
 * SITE_URL is set per environment with `aws amplifygen3 var set SITE_URL ...`.
 */
export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: { default: `${BRAND.name}: what did you give back this year?`, template: `%s · ${BRAND.name}` },
  description,
  openGraph: { type: "website", siteName: BRAND.name, title: BRAND.name, description, images: ["/u/demo/2026/image/landscape"] },
  twitter: { card: "summary_large_image", title: BRAND.name, description, images: ["/u/demo/2026/image/landscape"] },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = { themeColor: "#fbf6ec", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: AUTH_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <FunnelListener />
      </body>
    </html>
  );
}
