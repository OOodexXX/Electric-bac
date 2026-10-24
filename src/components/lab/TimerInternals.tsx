"use client";

import type { ReactNode } from "react";
import type { TimerInternals as Internals } from "@/lib/circuit/simulate";
import { formatSI } from "@/lib/circuit/units";

// ما يحدث داخل كل مؤقت NE555 أثناء التشغيل: المقارنان والقلاب والمخرج وترانزستور التفريغ.
// كل القيم من نتيجة المحرك (ComponentResult.timer)، لا شيء مرسوم مسبقًا.
export function TimerInternalsPanel({ timers }: { timers: { id: string; label: string; out: number; internals: Internals }[] }) {
  if (timers.length === 0) return null;
  return (
    <>
      {timers.map((t) => (
        <TimerCard key={t.id} label={t.label} out={t.out} internals={t.internals} />
      ))}
    </>
  );
}

function TimerCard({ label, out, internals: s }: { label: string; out: number; internals: Internals }) {
  const v = (x: number) => formatSI(x, "V");
  return (
    <section aria-label={`داخل المؤقت ${label}`} className="mb-4 rounded-md border border-line bg-surface p-3 text-sm">
      <h2 className="font-bold text-navy">
        داخل المؤقت <bdi dir="ltr">{label}</bdi> <span className="text-xs font-normal text-muted">(NE555)</span>
      </h2>

      <ul className="mt-2 space-y-2">
        <Row
          title="المقارن 1"
          active={s.trigger}
          activeText="مفعّل ⇐ يضبط القلاب (S)"
          floating={s.floating.trig}
          expression={`TRIG = ${v(s.voltages.trig)} ${s.voltages.trig < s.voltages.lowThreshold ? "<" : "≥"} ⅓ VCC = ${v(s.voltages.lowThreshold)}`}
        />
        <Row
          title="المقارن 2"
          active={s.threshold}
          activeText="مفعّل ⇐ يصفّر القلاب (R)"
          floating={s.floating.thr}
          expression={`THR = ${v(s.voltages.thr)} ${s.voltages.thr > s.voltages.highThreshold ? ">" : "≤"} ⅔ VCC = ${v(s.voltages.highThreshold)}`}
        />
        <Row
          title="التصفير RST"
          active={s.reset}
          activeText="مفعّل ⇐ Q = 0 مهما كان المقارنان"
          floating={s.floating.rst}
          expression={s.voltages.supply < 1 ? "المؤقت بلا تغذية" : `RST = ${v(s.voltages.rst)}`}
        />
      </ul>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Box label="القلاب" value={<span dir="ltr">Q = {s.q ? 1 : 0}</span>} on={s.q} />
        <Box label="المخرج OUT" value={<span dir="ltr">{v(out)}</span>} on={s.q} />
        <Box label="التفريغ DIS" value={s.discharge ? "مشبع" : "محصور"} on={s.discharge} />
      </div>
      <p className="mt-2 text-xs text-muted">
        {s.discharge
          ? "الترانزستور مشبع: DIS موصول بـ GND، فتفرغ المكثفة عبره."
          : "الترانزستور محصور: DIS مفتوح، فتشحن المكثفة."}
      </p>
      <p className="mt-1 text-xs text-muted">
        الأولوية: RST ثم المقارن 1 ثم المقارن 2. إذا لم يُفعَّل أي منها يحتفظ القلاب بحالته: هذه هي ذاكرة المؤقت.
      </p>
    </section>
  );
}

function Row({
  title,
  active,
  activeText,
  floating,
  expression,
}: {
  title: string;
  active: boolean;
  activeText: string;
  floating: boolean;
  expression: string;
}) {
  return (
    <li className="rounded border border-line bg-white px-2 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-ink">{title}</span>
        <span
          className={`rounded px-1.5 py-0.5 text-[11px] ${
            floating ? "bg-warn-soft text-ink" : active ? "bg-ok-soft text-ok" : "bg-surface text-muted"
          }`}
        >
          {floating ? "غير موصول" : active ? activeText : "غير مفعّل"}
        </span>
      </div>
      {!floating && (
        <div dir="ltr" className="mt-0.5 text-start font-mono text-xs text-muted">
          {expression}
        </div>
      )}
    </li>
  );
}

function Box({ label, value, on }: { label: string; value: ReactNode; on: boolean }) {
  return (
    <div className={`rounded border px-1 py-1.5 ${on ? "border-ok/40 bg-ok-soft" : "border-line bg-white"}`}>
      <div className="text-[11px] text-muted">{label}</div>
      <div className="font-semibold text-ink">{value}</div>
    </div>
  );
}
