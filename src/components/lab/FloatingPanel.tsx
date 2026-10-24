"use client";

import { useState, type ReactNode } from "react";

// لوحة عائمة فوق لوحة الرسم، قابلة للطي حتى لا تغطي الدارة.
export function FloatingPanel({
  title,
  side,
  children,
}: {
  title: ReactNode;
  side: "left" | "right";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div
      dir="rtl"
      className={`absolute ${side === "right" ? "right-3" : "left-3"} top-3 z-10 rounded-md border border-line bg-white/95 text-xs shadow-sm ${open ? "w-64" : "w-auto"}`}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 font-semibold text-ink hover:text-electric"
      >
        <span className="flex items-center gap-2">{title}</span>
        <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      {open && <div className="border-t border-line p-3">{children}</div>}
    </div>
  );
}
