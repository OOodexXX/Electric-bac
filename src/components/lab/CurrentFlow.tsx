"use client";

import { useEffect, useRef } from "react";
import { GRID } from "@/lib/circuit/catalog";
import { terminalPoints, type Circuit, type Point } from "@/lib/circuit/model";
import type { SimulationOk } from "@/lib/circuit/simulate";
import { formatSI } from "@/lib/circuit/units";
import { FloatingPanel } from "./FloatingPanel";

// حركة الإلكترونات وجهة التيار (انظر docs/decisions.md).
// كل شيء هنا مبني على نتائج المحرك: سرعة النقاط = scale × |I|، واتجاهها من إشارة I.

export type FlowMode = "electrons" | "current" | "both";

export const DOT_SPACING = 16; // px بين إلكترونين متتاليين
const MAX_SPEED = 600; // px/s: سقف حتى تبقى الحركة مقروءة
const MIN_SPEED = 0.5; // px/s: أبطأ من هذا تبدو النقاط ثابتة
export const TARGET_SPEED = 90; // px/s لأكبر تيار عند الضغط على «تشغيل»

type Segment = { key: string; a: Point; b: Point; current: number };

// كل مسار يجري فيه تيار: الأسلاك، والعناصر ذات الطرفين (من الطرف الأول إلى الثاني).
export function flowSegments(circuit: Circuit, result: SimulationOk): Segment[] {
  const px = (p: Point) => ({ x: p.x * GRID, y: p.y * GRID });
  const segments: Segment[] = [];
  for (const w of circuit.wires) {
    const current = result.wires[w.id] ?? 0;
    if (current !== 0) segments.push({ key: w.id, a: px(w.a), b: px(w.b), current });
  }
  for (const c of circuit.components) {
    const t = terminalPoints(c);
    const current = result.components[c.id]?.current ?? 0;
    if (t.length === 2 && current !== 0) segments.push({ key: c.id, a: px(t[0]), b: px(t[1]), current });
  }
  return segments;
}

export function maxCurrent(circuit: Circuit, result: SimulationOk): number {
  return Math.max(0, ...flowSegments(circuit, result).map((s) => Math.abs(s.current)));
}

export function FlowLayer({
  circuit,
  result,
  mode,
  scale,
}: {
  circuit: Circuit;
  result: SimulationOk;
  mode: FlowMode;
  // px/s لكل أمبير
  scale: number;
}) {
  const segments = flowSegments(circuit, result);
  return (
    <g pointerEvents="none">
      {mode !== "current" && <ElectronDots segments={segments} scale={scale} />}
      {mode !== "electrons" &&
        segments
          .filter((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) >= GRID * 2)
          .map((s) => <CurrentArrow key={`i-${s.key}`} segment={s} />)}
    </g>
  );
}

// السرعة الموقّعة (px/s) لنقاط مسار: موجبة ⇒ تنزاح النقاط من b إلى a.
// التيار من a إلى b ⇒ الإلكترونات من b إلى a.
function dotVelocity(s: Segment, scale: number): number {
  const speed = Math.min(MAX_SPEED, scale * Math.abs(s.current));
  if (speed < MIN_SPEED) return 0;
  return s.current > 0 ? speed : -speed;
}

// تُحرَّك النقاط بحلقة requestAnimationFrame تراكم الإزاحة: offset += v × dt.
// لا نستعمل حركة CSS لأن تغيير مدتها مع تغير الشدة (شحن المكثف مثلًا) يعيد حساب طورها فتقفز النقاط.
// هنا تتغير السرعة فقط وتكمل النقاط من موضعها.
function ElectronDots({ segments, scale }: { segments: Segment[]; scale: number }) {
  const lines = useRef(new Map<string, SVGLineElement>());
  const velocities = useRef(new Map<string, number>());
  const offsets = useRef(new Map<string, number>());

  useEffect(() => {
    velocities.current = new Map(segments.map((s) => [s.key, dotVelocity(s, scale)]));
  });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // بعد العودة إلى تبويب مخفي لا نريد قفزة كبيرة.
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      for (const [key, line] of lines.current) {
        const v = velocities.current.get(key) ?? 0;
        const offset = (((offsets.current.get(key) ?? 0) + v * dt) % DOT_SPACING + DOT_SPACING) % DOT_SPACING;
        offsets.current.set(key, offset);
        line.setAttribute("stroke-dashoffset", offset.toFixed(2));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return segments.map((s) => (
    <line
      key={`e-${s.key}`}
      ref={(el) => {
        if (el) lines.current.set(s.key, el);
        else lines.current.delete(s.key);
      }}
      x1={s.a.x}
      y1={s.a.y}
      x2={s.b.x}
      y2={s.b.y}
      stroke="#2563eb"
      strokeWidth={4.5}
      strokeLinecap="round"
      strokeDasharray={`0 ${DOT_SPACING}`}
    />
  ));
}

function CurrentArrow({ segment: s }: { segment: Segment }) {
  const sign = s.current > 0 ? 1 : -1;
  const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
  const d = { x: ((s.b.x - s.a.x) / len) * sign, y: ((s.b.y - s.a.y) / len) * sign };
  const m = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
  const tip = { x: m.x + d.x * 7, y: m.y + d.y * 7 };
  const left = { x: m.x - d.x * 5 - d.y * 5, y: m.y - d.y * 5 + d.x * 5 };
  const right = { x: m.x - d.x * 5 + d.y * 5, y: m.y - d.y * 5 - d.x * 5 };
  return (
    <polygon
      points={`${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`}
      fill="#dc2626"
      stroke="#ffffff"
      strokeWidth={1}
    />
  );
}

export function FlowControls({
  mode,
  setMode,
  boost,
  setBoost,
  largest,
  onRecalibrate,
}: {
  mode: FlowMode;
  setMode: (m: FlowMode) => void;
  boost: number;
  setBoost: (b: number) => void;
  largest: number;
  onRecalibrate: () => void;
}) {
  const modes: [FlowMode, string][] = [
    ["electrons", "الإلكترونات"],
    ["current", "جهة التيار"],
    ["both", "الاثنان"],
  ];
  return (
    <FloatingPanel side="right" title="حركة الإلكترونات والتيار">
      <div className="flex rounded-md border border-line p-0.5" role="group" aria-label="ما يُعرض">
        {modes.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
            className={`flex-1 rounded px-1.5 py-1 ${mode === id ? "bg-navy text-white" : "text-muted hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <ul className="mt-2 space-y-1 text-ink">
        {mode !== "current" && (
          <li className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#2563eb]" />
            الإلكترونات: تتحرك من القطب − إلى القطب + خارج المولد.
          </li>
        )}
        {mode !== "electrons" && (
          <li className="flex items-center gap-2">
            <span className="inline-block h-0 w-0 shrink-0 border-y-[5px] border-s-[8px] border-y-transparent border-s-[#dc2626]" />
            جهة التيار الاصطلاحية: من + إلى − خارج المولد.
          </li>
        )}
      </ul>

      {mode !== "current" && (
        <div className="mt-2 border-t border-line pt-2">
          <label className="flex items-center justify-between gap-2">
            <span>تسريع العرض</span>
            <span dir="ltr" className="font-mono">
              ×{boost < 1 ? boost.toFixed(2) : boost.toFixed(1)}
            </span>
          </label>
          <input
            type="range"
            min={-2}
            max={2}
            step={0.05}
            value={Math.log10(boost)}
            onChange={(e) => setBoost(10 ** Number(e.target.value))}
            className="mt-1 w-full accent-[#0891b2]"
            aria-label="تسريع العرض"
          />
          <p className="mt-1 text-muted">
            السرعة تتناسب مع الشدة: ضعف الشدة = ضعف السرعة. أكبر شدة حاليًا {formatSI(largest, "A")}.
          </p>
          <button type="button" onClick={onRecalibrate} className="mt-1 text-electric underline">
            إعادة ضبط السرعة على الدارة الحالية
          </button>
          <p className="mt-1 text-muted">
            في الواقع تتحرك الإلكترونات ببطء شديد (أجزاء من المليمتر في الثانية). الحركة هنا مكبّرة للتوضيح.
          </p>
        </div>
      )}
    </FloatingPanel>
  );
}
