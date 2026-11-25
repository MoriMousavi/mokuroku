import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic, Noto_Naskh_Arabic } from "next/font/google";
import { brand } from "@/lib/brand";
import { AuthSessionProvider } from "@/components/providers/session-provider";
import "./globals.css";

/**
 * UI family: IBM Plex Sans Arabic — matched Persian + Latin proportions,
 * calm editorial sans suitable for a digital library product.
 */
const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-ui",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

/**
 * Literary family: Noto Naskh Arabic — for book titles, quotes, and
 * reading-oriented content where a Naskh voice elevates the catalog.
 */
const naskh = Noto_Naskh_Arabic({
  variable: "--font-naskh",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: `${brand.APP_NAME} · ${brand.APP_NAME_EN}`,
  description: brand.APP_TAGLINE_FA,
  applicationName: brand.APP_NAME_EN,
  appleWebApp: {
    capable: true,
    title: brand.APP_NAME,
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
  themeColor: "#7d3b40",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${plexArabic.variable} ${naskh.variable} ${plexArabic.className} h-full antialiased`}
    >
      <body className="min-h-full font-sans antialiased">
        <AuthSessionProvider>{children}</AuthSessionProvider>
      </body>
    </html>
  );
}
