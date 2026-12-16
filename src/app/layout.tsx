import type { Metadata, Viewport } from "next";
import { Fraunces, Geist } from "next/font/google";

import { SITE_NAME, siteUrl } from "@/lib/site";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz"],
});

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: `${SITE_NAME} · Mukena dan busana muslim`, template: `%s · ${SITE_NAME}` },
  description: "Katalog mukena, gamis, dan busana muslim Faradiba. Harga dan stok mengikuti toko.",
  openGraph: { siteName: SITE_NAME, locale: "id_ID", type: "website" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf7f2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geistSans.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
