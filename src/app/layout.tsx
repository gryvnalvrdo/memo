import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const inter = localFont({
  src: "./fonts/inter-latin-var.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-inter",
  display: "swap",
  fallback: [
    "system-ui",
    "-apple-system",
    "Segoe UI",
    "Roboto",
    "Arial",
    "sans-serif",
  ],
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
    icon: [{ url: "/gmm-logo.png", type: "image/png" }],
    shortcut: ["/gmm-logo.png"],
    apple: [{ url: "/gmm-logo.png", type: "image/png" }],
  },
  openGraph: {
    title: "Memo GMM",
    description:
      "Portal Pengajuan dan Persetujuan Memo Internal PT Global Megaputra Mandiri",
    siteName: "Memo GMM",
    type: "website",
    images: [{ url: "/gmm-logo.png", alt: "Logo Memo GMM" }],
  },
  twitter: {
    card: "summary",
    title: "Memo GMM",
    description:
      "Portal Pengajuan dan Persetujuan Memo Internal PT Global Megaputra Mandiri",
    images: ["/gmm-logo.png"],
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
