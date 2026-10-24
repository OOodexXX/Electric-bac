"use client";

import { useState } from "react";
import { BidiText } from "@/components/BidiText";
import type { Phasor } from "@/lib/circuit/simulate";
import { formatSI } from "@/lib/circuit/units";

// تمثيل فرينل: شعاع لكل فولطمتر وأمبيرمتر، طوله القيمة المنتجة وزاويته الطور (التوافقية الأساسية على
// آخر دور كامل، انظر accumulate في simulate.ts). الأطوار تُعرض بالنسبة لمقدار مرجعي يختاره التلميذ.

export type FresnelEntry = { id: string; label: string; unit: "V" | "A"; phasor?: Phasor };

const COLORS = ["#0891b2", "#dc2626", "#16a34a", "#7c3aed", "#d97706", "#db2777", "#0d9488", "#4f46e5"];
const SIZE = 300;
const C = SIZE / 2;
const R = 110;

// زاوية في ]−180°، 180°].
const wrap = (deg: number) => {
  const d = (((deg + 180) % 360) + 360) % 360 - 180;
  return d === -180 ? 180 : d;
};
// بقايا حسابية صغيرة تُعرض صفرًا (−0.0° مثلًا).
const formatAngle = (deg: number) => `${Math.abs(deg) < 0.05 ? "0.0" : deg.toFixed(1)}°`;

export function FresnelPanel({ entries }: { entries: FresnelEntry[] }) {
  const [open, setOpen] = useState(true);
  const [refId, setRefId] = useState<string | null>(null);

  const ready = entries.filter((e) => e.phasor);
  // مقدار شبه معدوم (تيار الحيادي في حمولة متوازنة مثلًا): طوره لا معنى له، فلا نرسمه.
  const largest = (unit: "V" | "A") => Math.max(0, ...ready.filter((e) => e.unit === unit).map((e) => e.phasor!.rms));
  const negligible = (e: FresnelEntry) => e.phasor!.rms <= 1e-3 * largest(e.unit);
  const drawable = ready.filter((e) => !negligible(e));
  const reference =
    drawable.find((e) => e.id === refId) ?? drawable.find((e) => e.unit === "V") ?? drawable[0] ?? null;
  const angleOf = (e: FresnelEntry) => wrap(e.phasor!.phase - (reference?.phasor!.phase ?? 0));
  const colorOf = (e: FresnelEntry) => COLORS[entries.indexOf(e) % COLORS.length];
  const hasBoth = drawable.some((e) => e.unit === "V") && drawable.some((e) => e.unit === "A");

  return (
    <section aria-label="تمثيل فرينل" className="border-t border-line bg-white px-3 pb-2 pt-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-xs font-semibold text-ink hover:text-electric"
      >
        <span>
          تمثيل فرينل <bdi dir="ltr">(Diagramme de Fresnel)</bdi>
        </span>
        <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <>
          {ready.length === 0 ? (
            <p className="mt-1 text-xs text-muted">تظهر الأشعة بعد دور كامل من التشغيل.</p>
          ) : (
            <div className="mt-1 flex flex-wrap items-start gap-4">
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full max-w-[300px] rounded border border-line bg-surface" role="img" aria-label="أشعة فرينل">
                <circle cx={C} cy={C} r={R} fill="none" stroke="var(--color-line)" />
                {Array.from({ length: 12 }, (_, k) => {
                  const a = (k * 30 * Math.PI) / 180;
                  return (
                    <line
                      key={k}
                      x1={C}
                      y1={C}
                      x2={C + (R + 8) * Math.cos(a)}
                      y2={C - (R + 8) * Math.sin(a)}
                      stroke="var(--color-line)"
                      strokeWidth={k % 3 === 0 ? 1.2 : 0.6}
                    />
                  );
                })}
                <text x={C + R + 10} y={C - 4} fontSize={9} fill="var(--color-muted)" textAnchor="end">
                  0°
                </text>
                {drawable.map((e) => (
                  <Arrow key={e.id} entry={e} angle={angleOf(e)} length={(e.phasor!.rms / largest(e.unit)) * (e.unit === "A" ? 0.75 : 1) * R} color={colorOf(e)} />
                ))}
              </svg>
              <div className="min-w-0 text-xs">
                <label className="flex items-center gap-2 text-muted">
                  مرجع الأطوار:
                  <select
                    value={reference?.id ?? ""}
                    onChange={(ev) => setRefId(ev.target.value)}
                    className="rounded border border-line bg-white px-1 py-0.5 text-ink"
                  >
                    {drawable.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.label}
                      </option>
                    ))}
                  </select>
                </label>
                <table dir="ltr" className="mt-2 font-mono">
                  <thead className="text-muted">
                    <tr>
                      <th className="pe-3 text-left font-normal" />
                      <th className="pe-3 text-left font-normal">eff</th>
                      <th className="text-left font-normal">φ / {reference?.label}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((e) => (
                      <tr key={e.id}>
                        <td className="pe-3 font-semibold" style={{ color: e.phasor && !negligible(e) ? colorOf(e) : undefined }}>
                          {e.label}
                        </td>
                        <td className="pe-3 text-ink">{e.phasor ? formatSI(e.phasor.rms, e.unit) : "—"}</td>
                        <td className="text-ink">{e.phasor && !negligible(e) ? formatAngle(angleOf(e)) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <p className="mt-1 text-xs text-muted">
            <BidiText text="كل مقدار جيبي x = X √2 sin(ωt + φ) شعاع طوله القيمة المنتجة X وزاويته φ، مرسوم عند t = 0 (الزاوية الموجبة عكس عقارب الساعة: متقدم على المرجع)." />{" "}
            {hasBoth && "للتوترات وللشدات (متقطعة) سلّمان مختلفان. "}
            الطور محسوب للتوافقية الأساسية على آخر دور كامل.
          </p>
        </>
      )}
    </section>
  );
}

function Arrow({ entry, angle, length, color }: { entry: FresnelEntry; angle: number; length: number; color: string }) {
  const a = (angle * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), -Math.sin(a)];
  const [tx, ty] = [C + length * ux, C + length * uy];
  // رأس السهم: مثلث صغير عند الطرف.
  const head = 8;
  const [bx, by] = [tx - head * ux, ty - head * uy];
  const [nx, ny] = [-uy * 4, ux * 4];
  return (
    <g>
      <line x1={C} y1={C} x2={bx} y2={by} stroke={color} strokeWidth={2} strokeDasharray={entry.unit === "A" ? "5 3" : undefined} />
      <polygon points={`${tx},${ty} ${bx + nx},${by + ny} ${bx - nx},${by - ny}`} fill={color} />
      <text
        x={C + (length + 12) * ux}
        y={C + (length + 12) * uy + 3}
        fontSize={10}
        fontWeight={600}
        fill={color}
        textAnchor={ux > 0.3 ? "start" : ux < -0.3 ? "end" : "middle"}
      >
        {entry.label}
      </text>
    </g>
  );
}
