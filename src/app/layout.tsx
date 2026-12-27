import type { Metadata } from "next";
import type { Session } from "next-auth";
import {
  IBM_Plex_Sans_Arabic,
  Libre_Baskerville,
  Noto_Naskh_Arabic,
} from "next/font/google";
import { brand } from "@/lib/brand";
import { auth } from "@/lib/auth";
import { getRequestUser } from "@/lib/request-user";
import { DEFAULT_THEME, isThemeKey } from "@/lib/themes";
import { AuthSessionProvider } from "@/components/providers/session-provider";
import "./globals.css";

/**
 * UI family: IBM Plex Sans Arabic — matched Persian + Latin proportions,
 * calm editorial sans suitable for a digital library product.
 */
const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-ui",
  // Latin files remain available and load when Latin text is rendered.
  subsets: ["arabic"],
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
  preload: false,
});

/**
 * English brand serif — Times New Roman–like face for Mokuroku / Latin labels.
 */
const brandEn = Libre_Baskerville({
  variable: "--font-brand-en",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
  preload: false,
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

async function layoutUser() {
  let session: Session | null | undefined;
  try {
    session = await auth();
    const userID = session?.user?.id;
    if (!userID) return { theme: DEFAULT_THEME, session: session ?? null, profile: null };
    const row = await getRequestUser(userID);
    return {
      theme: isThemeKey(row?.ThemeKey) ? row!.ThemeKey : DEFAULT_THEME,
      session,
      profile: row
        ? { userID, displayName: row.DisplayName.trim() || row.Email }
        : null,
    };
  } catch {
    return { theme: DEFAULT_THEME, session, profile: null };
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { theme, session, profile } = await layoutUser();
  return (
    <html
      lang="fa"
      dir="rtl"
      data-theme={theme}
      className={`${plexArabic.variable} ${naskh.variable} ${brandEn.variable} ${plexArabic.className} h-full antialiased`}
    >
      <body className="min-h-full font-sans antialiased">
        <AuthSessionProvider initialSession={session} initialProfile={profile}>
          {children}
        </AuthSessionProvider>
      </body>
    </html>
  );
}
