import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Inter } from "next/font/google";
import { SwRegister } from "@/components/SwRegister";
import "./globals.css";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "রেজাল্ট ট্র্যাকার | School Result & Mark Tracker",
  description:
    "বাংলাদেশি স্কুল শ্রেণি শিক্ষকদের জন্য সহজ মোবাইল-ফার্স্ট নম্বর এন্ট্রি, স্বয়ংক্রিয় ফলাফল ও রেজাল্ট কার্ড ট্র্যাকার",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon-192.svg",
    apple: "/icons/icon-192.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" className={`${hindSiliguri.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-white text-[#111827] font-sans antialiased">
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
