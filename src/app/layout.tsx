import type { Metadata } from "next";
import {
  IBM_Plex_Sans_Arabic,
  Libre_Baskerville,
  Noto_Naskh_Arabic,
} from "next/font/google";
import { eq } from "drizzle-orm";
import { brand } from "@/lib/brand";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { DEFAULT_THEME, isThemeKey } from "@/lib/themes";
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

/**
 * English brand serif — Times New Roman–like face for Mokuroku / Latin labels.
 */
const brandEn = Libre_Baskerville({
  variable: "--font-brand-en",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: `${brand.APP_NAME} · ${brand.APP_NAME_EN}`,
  description: brand.APP_NAME,
  applicationName: brand.APP_NAME_EN,
  appleWebApp: {
    capable: true,
    title: brand.APP_NAME_EN,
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

async function userTheme(): Promise<string> {
  try {
    const session = await auth();
    const userID = session?.user?.id;
    if (!userID) return DEFAULT_THEME;
    const row = await db
      .select({ ThemeKey: users.ThemeKey })
      .from(users)
      .where(eq(users.UserID, userID))
      .limit(1)
      .then((r) => r[0]);
    return isThemeKey(row?.ThemeKey) ? row!.ThemeKey : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const theme = await userTheme();
  return (
    <html
      lang="fa"
      dir="rtl"
      data-theme={theme}
      className={`${plexArabic.variable} ${naskh.variable} ${brandEn.variable} ${plexArabic.className} h-full antialiased`}
    >
      <body className="min-h-full font-sans antialiased">
        <AuthSessionProvider>{children}</AuthSessionProvider>
      </body>
    </html>
  );
}
