import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import PWARegister from "../components/pwa/PWARegister";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#06110c",
};

export const metadata: Metadata = {
  title: "Staywise — Your Property. Your Control. One Platform.",
  description: "Staywise helps property owners manage their properties, tenants, rent, maintenance, documents, expenses, and property performance in one simple place.",
  applicationName: "Staywise",
  keywords: ["Property Management", "Tenant Management", "Rent Collection", "PG Management", "Real Estate Software", "Staywise"],
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Staywise",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body className="min-h-full bg-[#F7F8F6] text-[#171717] flex flex-col selection:bg-[#06110c] selection:text-white">
        {children}
        <PWARegister />
      </body>
    </html>
  );
}
