"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type LessonTab = { id: string; label: string; panel: ReactNode };

// تبويبات يمكن الوصول إليها بلوحة المفاتيح (نمط WAI-ARIA Tabs).
// التبويب المفتوح يُحفظ في رابط الصفحة (#scientific مثلًا) حتى يمكن مشاركته.
export function LessonTabs({ tabs }: { tabs: LessonTab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const fromHash = window.location.hash.slice(1);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- الرابط متاح في المتصفح فقط
    if (tabs.some((t) => t.id === fromHash)) setActive(fromHash);
  }, [tabs]);

  function select(id: string, focus = false) {
    setActive(id);
    history.replaceState(null, "", `#${id}`);
    if (focus) buttons.current[id]?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    const i = tabs.findIndex((t) => t.id === active);
    // الصفحة من اليمين إلى اليسار: السهم الأيسر ينتقل إلى التبويب التالي.
    const moves: Record<string, number> = {
      ArrowLeft: (i + 1) % tabs.length,
      ArrowRight: (i - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    select(tabs[moves[e.key]].id, true);
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label="أقسام الدرس"
        onKeyDown={onKeyDown}
        className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 pt-3 [scrollbar-width:thin] sm:-mx-8 sm:px-8"
      >
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                buttons.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(tab.id)}
              className={`relative -mb-px shrink-0 whitespace-nowrap rounded-t-lg border-b-2 px-3.5 py-3 text-sm transition-colors ${
                selected
                  ? "border-electric bg-electric-soft/50 font-semibold text-heading"
                  : "border-transparent text-muted hover:bg-surface hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`panel-${tab.id}`}
          aria-labelledby={`tab-${tab.id}`}
          hidden={tab.id !== active}
          tabIndex={0}
          className="py-7 focus:outline-none sm:py-8"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
