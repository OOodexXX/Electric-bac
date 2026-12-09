"use client";

import type { LogicValue } from "@/lib/circuit/logic";
import type { Circuit } from "@/lib/circuit/model";
import { formatSI } from "@/lib/circuit/units";
import { FloatingPanel } from "./FloatingPanel";

// الزمن في محاكاة المنطق: لوحة التحكم (إيقاف، خطوة، سرعة) والمخطط الزمني (chronogramme).

export type Signal = { id: string; label: string };
export type Sample = { t: number; values: Record<string, LogicValue> };

// الإشارات المعروضة في المخطط: الساعات، ثم المداخل، ثم المبيّنات.
export function timelineSignals(circuit: Circuit): Signal[] {
  const order = ["clock", "logic_input", "logic_probe"] as const;
  return order.flatMap((kind) =>
    circuit.components
      .filter((c) => c.kind === kind)
      .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }))
      .map((c) => ({ id: c.id, label: c.label })),
  );
}

// يضيف عينة جديدة ويحذف ما خرج من النافذة الزمنية.
export function appendSample(history: Sample[], sample: Sample, window: number): Sample[] {
  const last = history[history.length - 1];
  const same = last && Object.keys(sample.values).every((k) => last.values[k] === sample.values[k]);
  if (last && same && Object.keys(last.values).length === Object.keys(sample.values).length) return history;
  const kept = history.filter((s) => s.t >= sample.t - window * 1.5 && s.t <= sample.t);
  return [...kept.filter((s) => s.t < sample.t), sample];
}

const ROW = 30;

export function TimingDiagram({
  signals,
  history,
  now,
  window,
}: {
  signals: Signal[];
  history: Sample[];
  now: number;
  window: number;
}) {
  if (signals.length === 0) {
    return (
      <p className="border-t border-line bg-white px-3 py-2 text-xs text-muted">
        المخطط الزمني: أضف مولد ساعة أو مدخلًا أو مبيّنًا منطقيًا لترى إشاراته هنا.
      </p>
    );
  }
  const end = Math.max(now, window);
  const start = end - window;
  const x = (t: number) => ((t - start) / window) * 1000;

  return (
    <section aria-label="المخطط الزمني" className="border-t border-line bg-white px-3 pb-2 pt-1">
      <div className="flex items-center justify-between text-xs text-muted">
        <h2 className="font-semibold text-ink">المخطط الزمني</h2>
        <span dir="ltr">
          {formatSI(start, "s")} → {formatSI(end, "s")}
        </span>
      </div>
      <div dir="ltr" className="mt-1 flex">
        <ul className="w-14 shrink-0 font-mono text-xs">
          {signals.map((s) => (
            <li key={s.id} style={{ height: ROW }} className="flex items-center truncate pe-1 text-ink">
              {s.label}
            </li>
          ))}
        </ul>
        <svg
          viewBox={`0 0 1000 ${signals.length * ROW}`}
          preserveAspectRatio="none"
          className="min-w-0 flex-1 rounded border border-line bg-surface"
          style={{ height: signals.length * ROW }}
          role="img"
          aria-label="إشارات الدارة مع الزمن"
        >
          {signals.map((s, row) => (
            <Waveform key={s.id} id={s.id} history={history} row={row} start={start} end={end} x={x} />
          ))}
        </svg>
      </div>
    </section>
  );
}

function Waveform({
  id,
  history,
  row,
  start,
  end,
  x,
}: {
  id: string;
  history: Sample[];
  row: number;
  start: number;
  end: number;
  x: (t: number) => number;
}) {
  // فترات ثابتة القيمة: [من، إلى، القيمة].
  const runs: [number, number, LogicValue][] = [];
  const points = history.filter((s) => id in s.values);
  points.forEach((s, i) => {
    const from = Math.max(start, s.t);
    const to = i + 1 < points.length ? points[i + 1].t : end;
    if (to > start && to > from) runs.push([from, to, s.values[id]]);
  });

  const top = row * ROW + 6;
  const bottom = (row + 1) * ROW - 6;
  const y = (v: LogicValue) => (v === 1 ? top : v === 0 ? bottom : (top + bottom) / 2);

  return (
    <g>
      <line x1={0} x2={1000} y1={(row + 1) * ROW} y2={(row + 1) * ROW} stroke="#dbe3ee" vectorEffect="non-scaling-stroke" />
      {runs.map(([from, to, v], i) => (
        <g key={i}>
          {v === 1 && <rect x={x(from)} y={top} width={x(to) - x(from)} height={bottom - top} fill="#16a34a" opacity={0.12} />}
          <line
            x1={x(from)}
            x2={x(to)}
            y1={y(v)}
            y2={y(v)}
            stroke={v === "X" ? "#94a3b8" : "#16a34a"}
            strokeWidth={2}
            strokeDasharray={v === "X" ? "6 4" : undefined}
            vectorEffect="non-scaling-stroke"
          />
          {i > 0 && runs[i - 1][2] !== v && (
            <line
              x1={x(from)}
              x2={x(from)}
              y1={y(runs[i - 1][2])}
              y2={y(v)}
              stroke="#16a34a"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </g>
      ))}
    </g>
  );
}

export function LogicControls({
  time,
  paused,
  setPaused,
  canStep,
  onStep,
  timeScale,
  setTimeScale,
  showLegend = true,
  side = "right",
  actualScale = null,
}: {
  showLegend?: boolean;
  side?: "right" | "left";
  time: number;
  paused: boolean;
  setPaused: (p: boolean) => void;
  canStep: boolean;
  onStep: () => void;
  timeScale: number;
  setTimeScale: (s: number) => void;
  // السرعة التي يجري بها الزمن فعلًا حين تمنع الخطوة الزمنية القصوى بلوغ السرعة المطلوبة (وإلا null).
  actualScale?: number | null;
}) {
  const btn = "rounded-md border border-line bg-white px-2 py-1 hover:border-electric disabled:cursor-not-allowed disabled:opacity-40";
  const scaleText = (s: number) => `×${s >= 0.01 ? s.toFixed(2) : s.toExponential(0)}`;
  return (
    <FloatingPanel
      side={side}
      title={
        <>
          <span>الزمن</span>
          <span dir="ltr" className="font-mono font-normal text-muted">
            {time.toFixed(time < 10 ? 2 : 1)} s
          </span>
        </>
      }
    >
      <div className="flex items-center justify-between">
        <span className="text-muted">الزمن</span>
        <span dir="ltr" className="font-mono text-sm font-semibold">
          t = {time.toFixed(time < 10 ? 2 : 1)} s
        </span>
      </div>
      <div className="mt-2 flex gap-1.5">
        <button type="button" className={`${btn} flex-1`} onClick={() => setPaused(!paused)}>
          {paused ? "▶ متابعة" : "❚❚ إيقاف مؤقت"}
        </button>
        <button type="button" className={`${btn} flex-1`} disabled={!canStep} onClick={onStep} title="الانتقال إلى الجبهة التالية للساعة">
          خطوة ⏭
        </button>
      </div>
      <label className="mt-2 flex items-center justify-between gap-2">
        <span>سرعة الزمن</span>
        <span dir="ltr" className="font-mono">
          {scaleText(timeScale)}
        </span>
      </label>
      <input
        type="range"
        min={-4}
        max={0}
        step={0.05}
        value={Math.log10(timeScale)}
        onChange={(e) => setTimeScale(10 ** Number(e.target.value))}
        className="mt-1 w-full accent-[#0891b2]"
        aria-label="سرعة الزمن"
      />
      <p className="mt-1 text-muted">أبطئ الزمن لرؤية الساعات ذات التواتر العالي.</p>
      {actualScale !== null && (
        <p className="mt-1 rounded bg-warn-soft px-1.5 py-1 text-ink">
          السرعة الفعلية{" "}
          <span dir="ltr" className="font-mono">
            {scaleText(actualScale)}
          </span>{" "}
          فقط: نُبقي الخطوة الزمنية صغيرة حتى تبقى النتائج دقيقة.
        </p>
      )}
      {showLegend && (
      <ul className="mt-2 space-y-1 border-t border-line pt-2">
        <li className="flex items-center gap-2">
          <span className="inline-block h-1 w-5 rounded bg-[#16a34a]" /> السلك = 1
        </li>
        <li className="flex items-center gap-2">
          <span className="inline-block h-0.5 w-5 rounded bg-[#64748b]" /> السلك = 0
        </li>
        <li className="flex items-center gap-2">
          <span className="inline-block w-5 border-t-2 border-dashed border-[#94a3b8]" /> قيمة غير محددة (؟)
        </li>
      </ul>
      )}
    </FloatingPanel>
  );
}

// ---------- المخطط التماثلي: توترات وشدات تتغير مع الزمن (المكثفة والوشيعة) ----------

export type AnalogSignal = { id: string; label: string; unit: string };
export type AnalogSample = { t: number; values: Record<string, number> };

// أجهزة القياس والعناصر التخزينية: الفولطمتر والمكثفة بالتوتر، والأمبيرمتر والوشيعة بالشدة.
// والمؤقت NE555 بتوتر مخرجه (نتيجته voltage هي توتر OUT بالنسبة لـ GND).
export function analogSignals(circuit: Circuit): AnalogSignal[] {
  const unit: Partial<Record<string, string>> = { voltmeter: "V", capacitor: "V", ammeter: "A", inductor: "A", timer555: "V" };
  return circuit.components
    .filter((c) => unit[c.kind])
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }))
    .map((c) => ({ id: c.id, label: c.kind === "timer555" ? `${c.label} OUT` : c.label, unit: unit[c.kind]! }));
}

export function appendAnalogSample(history: AnalogSample[], sample: AnalogSample, window: number): AnalogSample[] {
  const kept = history.filter((s) => s.t >= sample.t - window * 1.2 && s.t < sample.t);
  return [...kept, sample];
}

const ANALOG_ROW = 48;

export function AnalogChart({
  signals,
  history,
  now,
  window,
}: {
  signals: AnalogSignal[];
  history: AnalogSample[];
  now: number;
  window: number;
}) {
  if (signals.length === 0) {
    return (
      <p className="border-t border-line bg-white px-3 py-2 text-xs text-muted">
        المنحنيات: أضف فولطمترًا أو أمبيرمترًا لترى تغير التوتر أو الشدة مع الزمن.
      </p>
    );
  }
  const end = Math.max(now, window);
  const start = end - window;
  const x = (t: number) => ((t - start) / window) * 1000;
  const last = history[history.length - 1];

  return (
    <section aria-label="المنحنيات مع الزمن" className="border-t border-line bg-white px-3 pb-2 pt-1">
      <div className="flex items-center justify-between text-xs text-muted">
        <h2 className="font-semibold text-ink">التوتر والشدة مع الزمن</h2>
        <span dir="ltr">
          {formatSI(start, "s")} → {formatSI(end, "s")}
        </span>
      </div>
      <div dir="ltr" className="mt-1 flex">
        <ul className="w-24 shrink-0 font-mono text-xs">
          {signals.map((s) => (
            <li key={s.id} style={{ height: ANALOG_ROW }} className="flex flex-col justify-center pe-1 text-ink">
              <span>{s.label}</span>
              <span className="text-muted">{last && s.id in last.values ? formatSI(last.values[s.id], s.unit) : "—"}</span>
            </li>
          ))}
        </ul>
        <svg
          viewBox={`0 0 1000 ${signals.length * ANALOG_ROW}`}
          preserveAspectRatio="none"
          className="min-w-0 flex-1 rounded border border-line bg-surface"
          style={{ height: signals.length * ANALOG_ROW }}
          role="img"
          aria-label="منحنيات التوتر والشدة"
        >
          {signals.map((s, row) => {
            const points = history.filter((h) => h.t >= start && s.id in h.values);
            const values = points.map((p) => p.values[s.id]);
            const lo = Math.min(0, ...values);
            const hi = Math.max(0, ...values);
            const span = hi - lo || 1;
            const top = row * ANALOG_ROW + 5;
            const height = ANALOG_ROW - 10;
            const y = (v: number) => top + height - ((v - lo) / span) * height;
            return (
              <g key={s.id}>
                <line x1={0} x2={1000} y1={(row + 1) * ANALOG_ROW} y2={(row + 1) * ANALOG_ROW} stroke="#dbe3ee" vectorEffect="non-scaling-stroke" />
                <line x1={0} x2={1000} y1={y(0)} y2={y(0)} stroke="#cbd5e1" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
                <polyline
                  points={points.map((p) => `${x(p.t)},${y(p.values[s.id])}`).join(" ")}
                  fill="none"
                  stroke={s.unit === "V" ? "#0891b2" : "#dc2626"}
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
