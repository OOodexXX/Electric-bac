import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { usableNavItems } from "@/lib/navigation";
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

export const viewport: Viewport = {
  themeColor: "#0b1d3a",
};

// يطبّق الوضع المحفوظ (أو وضع النظام) قبل أول رسم، حتى لا تومض الصفحة بالأبيض.
// المفتاح نفسه في ThemeToggle.tsx.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("kahraba.theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ar"
      dir="rtl"
      data-theme="light"
      suppressHydrationWarning
      className={`${arabic.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-card">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-muted md:flex-row md:items-center md:justify-between">
            <div>
              <p className="flex items-center gap-2 font-bold text-heading">
                <span aria-hidden className="grid h-6 w-6 place-items-center rounded-md bg-navy text-xs text-spark">
                  ⚡
                </span>
                كهرباء باك
              </p>
              <p className="mt-1">
                نسخة تطوير أولية. ترتيب الدروس من المخطط الرسمي 2026/2027، والشروح والتمارين مسودات تحتاج مراجعة أستاذ.
              </p>
            </div>
            <nav aria-label="روابط سريعة">
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {usableNavItems().map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="hover:text-electric">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
