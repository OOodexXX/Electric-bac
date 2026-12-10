"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, navIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/ThemeToggle";
import { isNavActive, plannedNavItems, SECTION_STATUS_LABELS, usableNavItems, type NavItem } from "@/lib/navigation";

// حالة كل قسم من navigation.ts (EB-006): على الحاسوب يظهر في الشريط ما يعمل فقط، والأقسام التي لم تُبنَ
// بعد في قائمة «قريبًا». على الهاتف تظهر الأقسام كلها في مجموعتين.
const USABLE = usableNavItems();
const PLANNED = plannedNavItems();

// شارة «جزئي» على خلفية الشريط الداكنة. نصها جزء من اسم الرابط، فيقرؤها قارئ الشاشة أيضًا.
function PartialMark() {
  return (
    <span className="ms-1.5 rounded-full bg-amber-300/15 px-1.5 py-px text-[11px] font-semibold text-amber-200">
      {SECTION_STATUS_LABELS.partial}
    </span>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [soonOpen, setSoonOpen] = useState(false);
  const soonRef = useRef<HTMLLIElement>(null);

  const soonActive = PLANNED.some((item) => isNavActive(pathname, item.href));

  // قائمة «قريبًا» تُغلق بـ Escape أو بالنقر خارجها.
  useEffect(() => {
    if (!soonOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSoonOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (!soonRef.current?.contains(e.target as Node)) setSoonOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [soonOpen]);

  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-navy/95 text-white shadow-[0_8px_24px_-16px_rgb(0_0_0/0.6)] backdrop-blur supports-[backdrop-filter]:bg-navy/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 text-lg font-bold">
          <span
            aria-hidden
            className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-cyan-400 to-accent text-navy shadow-[0_0_18px_-4px_rgb(34_211_238/0.7)]"
          >
            <Icon name="bolt" className="h-5 w-5" strokeWidth={2.2} />
          </span>
          كهرباء باك
        </Link>

        <nav id="main-nav" aria-label="القائمة الرئيسية" className="hidden min-w-0 lg:block">
          <ul className="flex items-center gap-0.5">
            {USABLE.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex items-center whitespace-nowrap rounded-lg px-2.5 py-2 text-sm transition-colors xl:px-3 ${
                      active
                        ? "bg-white/10 font-semibold text-white after:absolute after:inset-x-3 after:-bottom-[13px] after:h-0.5 after:rounded-full after:bg-cyan-400"
                        : "text-white/75 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {item.label}
                    {item.status === "partial" && <PartialMark />}
                  </Link>
                </li>
              );
            })}
            <li ref={soonRef} className="relative">
              <button
                type="button"
                aria-expanded={soonOpen}
                aria-controls="soon-nav"
                onClick={() => setSoonOpen((v) => !v)}
                className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm transition-colors xl:px-3 ${
                  soonActive || soonOpen ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
                }`}
              >
                {SECTION_STATUS_LABELS.planned}
                <span className="text-white/50">({PLANNED.length})</span>
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  className={`h-4 w-4 transition-transform ${soonOpen ? "rotate-180" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              {soonOpen && (
                <div
                  id="soon-nav"
                  className="absolute end-0 top-full mt-2 w-80 rounded-xl border border-white/10 bg-navy-soft p-2 shadow-2xl"
                >
                  <p className="px-3 pb-1 pt-2 text-xs text-white/60">أقسام لم تُبنَ بعد. كل رابط يشرح ما سيقدمه القسم.</p>
                  <ul>
                    {PLANNED.map((item) => (
                      <li key={item.href}>
                        <PlannedLink item={item} active={isNavActive(pathname, item.href)} onClick={() => setSoonOpen(false)} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            className="flex h-9 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm hover:bg-white/10 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
            {open ? "إغلاق" : "القائمة"}
          </button>
        </div>
      </div>

      {open && (
        <nav id="mobile-nav" aria-label="القائمة الرئيسية" className="border-t border-white/10 lg:hidden">
          <div className="mx-auto max-w-7xl px-4 py-3">
            <h2 className="px-3 text-xs font-semibold text-white/60">الأقسام المتاحة</h2>
            <ul className="mt-1 grid gap-1 sm:grid-cols-2">
              {USABLE.map((item) => {
                const active = isNavActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${
                        active ? "bg-white/10 font-semibold text-white" : "text-white/85 hover:bg-white/5"
                      }`}
                    >
                      <Icon name={navIcon(item.href)} className={`h-5 w-5 shrink-0 ${active ? "text-cyan-300" : "text-white/60"}`} />
                      <span>
                        {item.label}
                        {item.status === "partial" && <PartialMark />}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <h2 className="mt-3 border-t border-white/10 px-3 pt-3 text-xs font-semibold text-white/60">
              {SECTION_STATUS_LABELS.planned}: أقسام لم تُبنَ بعد
            </h2>
            <ul className="mt-1 grid gap-1 sm:grid-cols-2">
              {PLANNED.map((item) => (
                <li key={item.href}>
                  <PlannedLink item={item} active={isNavActive(pathname, item.href)} onClick={() => setOpen(false)} />
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}
    </header>
  );
}

// رابط قسم لم يُبنَ بعد: باهت، ومعه «قريبًا»، ويفتح صفحة تشرح ما سيقدمه.
function PlannedLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${
        active ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
      }`}
    >
      <Icon name={navIcon(item.href)} className="h-5 w-5 shrink-0 text-white/40" />
      <span className="flex-1">{item.label}</span>
      <span className="rounded-full border border-white/15 px-1.5 py-px text-[11px] text-white/60">
        {SECTION_STATUS_LABELS.planned}
      </span>
    </Link>
  );
}
