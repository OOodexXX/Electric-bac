"use client";

import { useState } from "react";
import { CATALOG, CATEGORIES, COMPONENT_KINDS, getDef, type ComponentKind } from "@/lib/circuit/catalog";
import { BidiText } from "@/components/BidiText";
import { TEMPLATE_CATEGORIES, TEMPLATES } from "@/lib/circuit/templates";
import { CircuitPreview } from "./CircuitPreview";
import { ComponentSymbol } from "./symbols";

export function Palette({
  placing,
  onPick,
  activeTemplate,
  onOpenTemplate,
}: {
  placing: ComponentKind | null;
  onPick: (kind: ComponentKind | null) => void;
  activeTemplate: string | null;
  onOpenTemplate: (slug: string) => void;
}) {
  const [tab, setTab] = useState<"elements" | "templates">("elements");
  return (
    <div className="flex flex-col gap-1">
      <div className="mb-1 flex rounded-md border border-line p-0.5" role="tablist" aria-label="القائمة">
        {(
          [
            ["elements", "العناصر"],
            ["templates", "القوالب"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`flex-1 rounded px-2 py-1 text-sm font-semibold ${tab === id ? "bg-navy text-white" : "text-muted hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "templates" ? (
        <TemplateList active={activeTemplate} onOpen={onOpenTemplate} />
      ) : (
        <ElementList placing={placing} onPick={onPick} />
      )}
    </div>
  );
}

function TemplateList({ active, onOpen }: { active: string | null; onOpen: (slug: string) => void }) {
  return (
    <>
      <p className="px-1 text-xs text-muted">دارات جاهزة مع شرحها. تُفتح نسخة منها في اللوحة، فعدّل عليها كما تشاء.</p>
      {TEMPLATE_CATEGORIES.map((cat) => (
        <section key={cat.id} className="mt-2">
          <h3 className="px-1 pb-1 text-sm font-semibold text-ink">{cat.label}</h3>
          <ul className="grid gap-2">
            {TEMPLATES.filter((t) => t.category === cat.id).map((t) => (
              <li key={t.slug}>
                <button
                  type="button"
                  onClick={() => onOpen(t.slug)}
                  aria-current={active === t.slug}
                  className={`w-full rounded-md border p-2 text-start transition-colors ${active === t.slug ? "border-electric bg-electric-soft" : "border-line bg-white hover:border-electric"}`}
                >
                  <CircuitPreview circuit={t.circuit} className="h-16 w-full" />
                  <span className="mt-1 block text-xs font-semibold text-ink">{t.title}</span>
                  <span className="block text-[11px] leading-snug text-muted">
                    <BidiText text={t.summary} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function ElementList({
  placing,
  onPick,
}: {
  placing: ComponentKind | null;
  onPick: (kind: ComponentKind | null) => void;
}) {
  // العناصر التي لا يحاكيها أي محرك بعد: موسومة في القائمة قبل وضعها، ويمكن إخفاؤها.
  const [hidePlanned, setHidePlanned] = useState(false);
  const planned = COMPONENT_KINDS.filter((k) => CATALOG[k].simulation === "planned").length;
  return (
    <>
      <p className="px-1 text-xs text-muted">اختر عنصرًا ثم انقر على اللوحة لوضعه.</p>
      {planned > 0 && (
        <label className="flex cursor-pointer items-start gap-2 px-1 py-1 text-xs text-muted">
          <input type="checkbox" checked={hidePlanned} onChange={(e) => setHidePlanned(e.target.checked)} className="mt-0.5 accent-electric" />
          <span>
            إخفاء العناصر غير المحاكاة ({planned}). يمكن رسمها، لكن المحرك لا يحسبها بعد.
          </span>
        </label>
      )}
      {CATEGORIES.map((cat) => {
        const kinds = COMPONENT_KINDS.filter((k) => CATALOG[k].category === cat.id && !(hidePlanned && CATALOG[k].simulation === "planned"));
        if (kinds.length === 0) return null;
        return (
          <details key={cat.id} open={cat.id === "basics" || cat.id === "measure"} className="group">
            <summary className="cursor-pointer select-none rounded px-1 py-1.5 text-sm font-semibold text-ink hover:bg-surface">
              {cat.label} <span className="text-xs font-normal text-muted">({kinds.length})</span>
            </summary>
            <ul className="grid grid-cols-2 gap-1 pb-2">
              {kinds.map((kind) => (
                <li key={kind}>
                  <PaletteItem kind={kind} active={placing === kind} onPick={onPick} />
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </>
  );
}

function PaletteItem({
  kind,
  active,
  onPick,
}: {
  kind: ComponentKind;
  active: boolean;
  onPick: (kind: ComponentKind | null) => void;
}) {
  const def = getDef(kind);
  const planned = def.simulation === "planned";
  const pad = 6;
  const viewBox = `${def.box.x - pad} ${def.box.y - pad} ${def.box.w + pad * 2} ${def.box.h + pad * 2}`;
  return (
    <button
      type="button"
      aria-pressed={active}
      title={planned ? `${def.label} — ${def.french}. غير محاكى بعد: ${def.plannedReason}` : `${def.label} — ${def.french}`}
      onClick={() => onPick(active ? null : kind)}
      className={`flex h-full w-full flex-col items-center gap-1 rounded-md border p-1.5 text-center text-[11px] leading-tight transition-colors ${
        active ? "border-electric bg-electric-soft text-navy" : "border-line bg-white hover:border-electric"
      } ${planned ? "border-dashed" : ""}`}
    >
      <svg
        viewBox={viewBox}
        className="h-9 w-full text-slate-700"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <ComponentSymbol kind={kind} props={Object.fromEntries(def.props.map((p) => [p.key, p.default]))} />
      </svg>
      <span>{def.label}</span>
      {planned && <span className="rounded bg-warn-soft px-1 text-[10px] font-semibold text-warn">غير محاكى بعد</span>}
    </button>
  );
}
