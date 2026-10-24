"use client";

import { formatSI } from "@/lib/circuit/units";

// شاشة راسم الاهتزاز: قناتان Y1 و Y2 على نافذة زمنية (دوران للمولد المتناوب)، كما في المخبر.
// العينات تُسجَّل عند كل خطوة حسابية (لا كل نبضة عرض)، فتظهر الإشارة بدقة حتى بالحركة البطيئة.

export type ScopeSample = { t: number; channels: Record<string, [number | null, number | null]> };

export function appendScopeSamples(history: ScopeSample[], samples: ScopeSample[], window: number): ScopeSample[] {
  const all = history.concat(samples);
  const now = all.length ? all[all.length - 1].t : 0;
  const start = all.findIndex((s) => s.t >= now - window * 1.05);
  return start > 0 ? all.slice(start) : all;
}

// لون كل قناة، مقروء على الشاشة الداكنة وفي جدول المقادير.
const COLORS = ["#06b6d4", "#ef4444"];
const W = 400;
const H = 240;
const DIVS_X = 10;
const DIVS_Y = 8;

// معايرة «جميلة» للمحور العمودي (فولط لكل تدريجة): 1، 2، 5 × 10ⁿ.
function niceDiv(max: number): number {
  const raw = Math.max(max, 1e-3) / (DIVS_Y / 2);
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((d) => d >= raw)!;
}

// المتوسطة والمنتجة بالتكامل على الزمن (طريقة شبه المنحرف): عدّ العينات وحده يزيد عينة طرفية واحدة
// فيعطي لجيب كامل متوسطًا غير معدوم.
function stats(points: { t: number; v: number }[]) {
  if (points.length < 2) return null;
  let sum = 0;
  let sumSq = 0;
  for (let i = 1; i < points.length; i++) {
    const dt = points[i].t - points[i - 1].t;
    sum += ((points[i].v + points[i - 1].v) / 2) * dt;
    sumSq += ((points[i].v ** 2 + points[i - 1].v ** 2) / 2) * dt;
  }
  const span = points[points.length - 1].t - points[0].t;
  const values = points.map((p) => p.v);
  const max = Math.max(...values);
  const min = Math.min(...values);
  // بقايا حسابية (أقل من 0.1 % من سعة الإشارة) تُعرض صفرًا: متوسط جيب كامل هو 0.
  const average = Math.abs(sum / span) < 1e-3 * Math.max(Math.abs(max), Math.abs(min)) ? 0 : sum / span;
  return { max, min, average, rms: Math.sqrt(sumSq / span) };
}

export function OscilloscopePanel({
  scopes,
  history,
  now,
  window,
  period,
}: {
  scopes: { id: string; label: string }[];
  history: ScopeSample[];
  now: number;
  window: number;
  // دور المولد المتناوب: المقادير تُحسب على آخر دور كامل.
  period: number | null;
}) {
  return (
    <>
      {scopes.map((s) => (
        <Screen key={s.id} id={s.id} label={s.label} history={history} now={now} window={window} period={period} />
      ))}
    </>
  );
}

function Screen({
  id,
  label,
  history,
  now,
  window,
  period,
}: {
  id: string;
  label: string;
  history: ScopeSample[];
  now: number;
  window: number;
  period: number | null;
}) {
  const start = now - window;
  const points = history.filter((h) => h.t >= start && h.channels[id]);
  const channel = (k: 0 | 1) => points.map((p) => ({ t: p.t, v: p.channels[id][k] })).filter((p) => p.v !== null) as { t: number; v: number }[];
  const traces = [channel(0), channel(1)];
  const vdiv = niceDiv(Math.max(0, ...traces.flat().map((p) => Math.abs(p.v))));
  const x = (t: number) => ((t - start) / window) * W;
  const y = (v: number) => H / 2 - (v / (vdiv * DIVS_Y)) * H;
  const measureFrom = period ? now - period : start;

  return (
    <section aria-label={`راسم الاهتزاز ${label}`} className="border-t border-line bg-white px-3 pb-2 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <h2 className="font-semibold text-ink">
          راسم الاهتزاز <bdi dir="ltr">{label}</bdi>
        </h2>
        <span dir="ltr">
          {formatSI(vdiv, "V")}/div · {formatSI(window / DIVS_X, "s")}/div
        </span>
      </div>
      <div className="mt-1 flex flex-wrap gap-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-md rounded bg-navy" role="img" aria-label="شاشة راسم الاهتزاز">
          {Array.from({ length: DIVS_X + 1 }, (_, i) => (
            <line key={`x${i}`} x1={(i * W) / DIVS_X} x2={(i * W) / DIVS_X} y1={0} y2={H} stroke="#13294d" strokeWidth={i === DIVS_X / 2 ? 1.5 : 1} />
          ))}
          {Array.from({ length: DIVS_Y + 1 }, (_, i) => (
            <line key={`y${i}`} y1={(i * H) / DIVS_Y} y2={(i * H) / DIVS_Y} x1={0} x2={W} stroke="#13294d" strokeWidth={i === DIVS_Y / 2 ? 1.5 : 1} />
          ))}
          {traces.map((tr, k) => (
            <polyline
              key={k}
              points={tr.map((p) => `${x(p.t)},${y(p.v)}`).join(" ")}
              fill="none"
              stroke={COLORS[k]}
              strokeWidth={2}
            />
          ))}
        </svg>
        <dl dir="ltr" className="grid grid-cols-[auto_auto_auto] content-start gap-x-3 gap-y-0.5 font-mono text-xs">
          <span />
          <span style={{ color: COLORS[0] }}>Y1</span>
          <span style={{ color: COLORS[1] }}>Y2</span>
          {(["max", "min", "average", "rms"] as const).map((key) => {
            const values = traces.map((tr) => stats(tr.filter((p) => p.t >= measureFrom - 1e-9)));
            const name = { max: "Umax", min: "Umin", average: "Umoy", rms: "Ueff" }[key];
            return (
              <div key={key} className="contents">
                <dt className="text-muted">{name}</dt>
                {values.map((s, k) => (
                  <dd key={k} className="text-ink">
                    {s ? formatSI(s[key], "V") : "—"}
                  </dd>
                ))}
              </div>
            );
          })}
        </dl>
      </div>
      <p className="mt-1 text-xs text-muted">
        راسم مثالي: مدخلاه معزولان (مقاومة لانهائية)، والمقادير محسوبة على {period ? "آخر دور كامل" : "النافذة المعروضة"}.
      </p>
    </section>
  );
}
