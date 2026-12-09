"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

// قائمة الزر الأيمن في المختبر. تظهر عند موضع المؤشر، وتُغلق بالنقر خارجها أو Esc أو التمرير.
// يمكن التنقل فيها بالأسهم (نمط WAI-ARIA Menu).

export type MenuItem =
  | { kind: "item"; label: string; shortcut?: string; onSelect: () => void; disabled?: boolean; danger?: boolean }
  | { kind: "separator" };

export function ContextMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  // لا تخرج القائمة من الشاشة: تُزاح إلى الداخل إن لزم.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    });
    el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [x, y]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const close = () => onClose();
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [onClose]);

  const onKeyDown = (e: KeyboardEvent) => {
    // لا تصل الأزرار إلى اختصارات المحرر (Delete مثلًا) ما دامت القائمة مفتوحة.
    e.stopPropagation();
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    if (buttons.length === 0) return;
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : e.key === "ArrowDown" ? (i + 1) % buttons.length : (i - 1 + buttons.length) % buttons.length;
    buttons[next].focus();
  };

  return (
    <div
      ref={ref}
      role="menu"
      dir="rtl"
      aria-label="أوامر"
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-50 min-w-56 rounded-xl border border-line bg-white p-1.5 text-sm text-ink shadow-[0_12px_32px_-8px_rgb(11_29_58/0.35)]"
    >
      {items.map((item, i) =>
        item.kind === "separator" ? (
          <div key={i} role="separator" className="my-1 h-px bg-line" />
        ) : (
          <button
            key={i}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
            className={`flex w-full items-center justify-between gap-6 rounded-lg px-3 py-1.5 text-start outline-none disabled:cursor-not-allowed disabled:opacity-40 ${
              item.danger ? "text-red-700 hover:bg-red-50 focus:bg-red-50" : "hover:bg-surface focus:bg-electric-soft/60"
            }`}
          >
            <span>{item.label}</span>
            {item.shortcut && (
              <kbd dir="ltr" className="font-sans text-xs text-muted">
                {item.shortcut}
              </kbd>
            )}
          </button>
        ),
      )}
    </div>
  );
}
