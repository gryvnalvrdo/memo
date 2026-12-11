import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Memo Internal HRD",
  description: "Sistem Pengajuan dan Persetujuan Memo Internal HRD",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} ${inter.className}`}>
      <body className="font-sans min-h-screen bg-[#f6f6f4] text-[#141517] antialiased">
        {children}
      </body>
    </html>
  );
}
