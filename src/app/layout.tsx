import type { Metadata } from "next";
import { Inter, Vazirmatn } from "next/font/google";
import { brand } from "@/lib/brand";
import { AuthSessionProvider } from "@/components/providers/session-provider";
import "./globals.css";

const vazirmatn = Vazirmatn({
  variable: "--font-vazirmatn",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: `${brand.APP_NAME} · ${brand.APP_NAME_EN}`,
  description: brand.APP_TAGLINE_FA,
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
      className={`${vazirmatn.variable} ${inter.variable} ${vazirmatn.className} h-full antialiased`}
    >
      <body className="min-h-full font-sans antialiased">
        <AuthSessionProvider>{children}</AuthSessionProvider>
      </body>
    </html>
  );
}
