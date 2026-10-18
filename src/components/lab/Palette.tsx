"use client";

import { CATALOG, CATEGORIES, COMPONENT_KINDS, getDef, type ComponentKind } from "@/lib/circuit/catalog";
import { ComponentSymbol } from "./symbols";

export function Palette({
  placing,
  onPick,
}: {
  placing: ComponentKind | null;
  onPick: (kind: ComponentKind | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="px-1 text-sm font-bold text-navy">العناصر</h2>
      <p className="px-1 text-xs text-muted">اختر عنصرًا ثم انقر على اللوحة لوضعه.</p>
      {CATEGORIES.map((cat) => {
        const kinds = COMPONENT_KINDS.filter((k) => CATALOG[k].category === cat.id);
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
    </div>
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
  const pad = 6;
  const viewBox = `${def.box.x - pad} ${def.box.y - pad} ${def.box.w + pad * 2} ${def.box.h + pad * 2}`;
  return (
    <button
      type="button"
      aria-pressed={active}
      title={`${def.label} — ${def.french}`}
      onClick={() => onPick(active ? null : kind)}
      className={`flex h-full w-full flex-col items-center gap-1 rounded-md border p-1.5 text-center text-[11px] leading-tight transition-colors ${
        active ? "border-electric bg-electric-soft text-navy" : "border-line bg-white hover:border-electric"
      }`}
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
    </button>
  );
}
