import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://memo-gmm.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "Memo GMM",
    template: "%s | Memo GMM",
  },
  description:
    "Portal Pengajuan dan Persetujuan Memo Internal PT Global Megaputra Mandiri",
  icons: {
    icon: [{ url: "/gmm-logo.jpg", type: "image/jpeg" }],
    shortcut: ["/gmm-logo.jpg"],
    apple: [{ url: "/gmm-logo.jpg", type: "image/jpeg" }],
  },
  openGraph: {
    title: "Memo GMM",
    description:
      "Portal Pengajuan dan Persetujuan Memo Internal PT Global Megaputra Mandiri",
    siteName: "Memo GMM",
    type: "website",
    images: [{ url: "/gmm-logo.jpg", alt: "Logo Memo GMM" }],
  },
  twitter: {
    card: "summary",
    title: "Memo GMM",
    description:
      "Portal Pengajuan dan Persetujuan Memo Internal PT Global Megaputra Mandiri",
    images: ["/gmm-logo.jpg"],
  },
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
