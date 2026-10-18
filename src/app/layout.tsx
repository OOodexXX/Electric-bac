import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const arabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "كهرباء باك",
    template: "%s | كهرباء باك",
  },
  description:
    "منصة تفاعلية للتحضير لبكالوريا الهندسة الكهربائية في الجزائر: دروس، محاكاة، وتمارين.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${arabic.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-white py-6 text-center text-sm text-muted">
          كهرباء باك — نسخة تطوير أولية. المحتوى الحالي تجريبي وليس المنهج الرسمي.
        </footer>
      </body>
    </html>
  );
}
