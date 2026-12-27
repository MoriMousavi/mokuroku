import type { Metadata } from "next";
import type { Session } from "next-auth";
import { preload } from "react-dom";
import { brand } from "@/lib/brand";
import { auth } from "@/lib/auth";
import { getRequestUser } from "@/lib/request-user";
import { DEFAULT_THEME, isThemeKey } from "@/lib/themes";
import { AuthSessionProvider } from "@/components/providers/session-provider";
import "./fonts.css";
import "./globals.css";

// IBM Plex Sans Arabic, Noto Naskh Arabic, and Libre Baskerville retain all
// original weights and characters. See fonts.css for the complementary subsets.
const primaryFonts = [
  "/fonts/IBMPlexSansArabic-400-arabic-common-043e6bea19df.woff2",
  "/fonts/IBMPlexSansArabic-600-arabic-common-b9c2d32bcc75.woff2",
  "/fonts/IBMPlexSansArabic-700-arabic-common-843ad563387d.woff2"
];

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
  for (const font of primaryFonts) {
    preload(font, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  }
  return (
    <html
      lang="fa"
      dir="rtl"
      data-theme={theme}
      className="app-fonts h-full antialiased"
    >
      <body className="min-h-full font-sans antialiased">
        <AuthSessionProvider initialSession={session} initialProfile={profile}>
          {children}
        </AuthSessionProvider>
      </body>
    </html>
  );
}
