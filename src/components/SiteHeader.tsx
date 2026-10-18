"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NAV_ITEMS } from "@/lib/navigation";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-20 bg-navy text-white shadow-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold">
          <span
            aria-hidden
            className="grid h-8 w-8 place-items-center rounded-md bg-electric text-navy"
          >
            ⚡
          </span>
          كهرباء باك
        </Link>

        <button
          type="button"
          className="rounded-md border border-white/30 px-3 py-1.5 text-sm lg:hidden"
          aria-expanded={open}
          aria-controls="main-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "إغلاق" : "القائمة"}
        </button>

        <nav id="main-nav" aria-label="القائمة الرئيسية" className="hidden lg:block">
          <ul className="flex flex-wrap items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`rounded-md px-3 py-2 text-sm transition-colors ${
                    isActive(item.href)
                      ? "bg-electric text-navy font-semibold"
                      : "text-white/85 hover:bg-navy-soft hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {open && (
        <nav aria-label="القائمة الرئيسية" className="border-t border-white/10 lg:hidden">
          <ul className="mx-auto grid max-w-7xl gap-1 px-4 py-3">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`block rounded-md px-3 py-2 ${
                    isActive(item.href)
                      ? "bg-electric text-navy font-semibold"
                      : "hover:bg-navy-soft"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
