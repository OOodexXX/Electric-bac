"use client";

import { useState } from "react";
import { getDef, type PropDef } from "@/lib/circuit/catalog";
import type { CircuitComponent, PropValue } from "@/lib/circuit/model";
import type { ComponentResult } from "@/lib/circuit/simulate";
import { checkNumber } from "@/lib/circuit/props";
import { MODE_LABELS } from "@/lib/circuit/switching";
import { BidiText } from "@/components/BidiText";
import { formatSI, parseSI } from "@/lib/circuit/units";

export type Selection = { type: "component" | "wire"; id: string } | null;

export function PropertiesPanel({
  selected,
  result,
  running,
  isWire,
  onChange,
  onRotate,
  onDelete,
}: {
  selected: CircuitComponent | null;
  result?: ComponentResult;
  running: boolean;
  isWire: boolean;
  onChange: (key: string, value: PropValue) => void;
  onRotate: () => void;
  onDelete: () => void;
}) {
  if (isWire) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-bold text-navy">سلك</h2>
        <p className="text-xs text-muted">يربط نقطتين. الأسلاك التي تتقاطع دون نقطة لحام غير متصلة.</p>
        <button type="button" onClick={onDelete} className="rounded-md border border-warn/50 px-3 py-1.5 text-sm text-warn hover:bg-warn-soft">
          حذف السلك
        </button>
      </div>
    );
  }

  if (!selected) return <Help />;

  const def = getDef(selected.kind);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-sm font-bold text-navy">
          {selected.label} — {def.label}
        </h2>
        <p className="text-xs text-muted">
          <span lang="fr" dir="ltr">
            {def.french}
          </span>
        </p>
      </div>

      {running && result && <Measurements kind={selected.kind} result={result} />}

      {def.simulation === "planned" && (
        <p className="rounded-md bg-warn-soft px-2 py-1.5 text-xs text-ink">
          هذا العنصر غير محاكى بعد: {def.plannedReason} يمكنك رسمه الآن، لكن الدارة التي فيه لا تُشغَّل.
        </p>
      )}

      {def.props.length === 0 ? (
        <p className="text-xs text-muted">لا توجد خصائص قابلة للتعديل.</p>
      ) : (
        def.props.map((p) => (
          <PropField key={`${selected.id}:${p.key}`} def={p} value={selected.props[p.key]} onChange={(v) => onChange(p.key, v)} />
        ))
      )}

      <div className="flex gap-2">
        <button type="button" onClick={onRotate} className="flex-1 rounded-md border border-line px-3 py-1.5 text-sm hover:border-electric">
          تدوير (R)
        </button>
        <button type="button" onClick={onDelete} className="flex-1 rounded-md border border-warn/50 px-3 py-1.5 text-sm text-warn hover:bg-warn-soft">
          حذف
        </button>
      </div>
    </div>
  );
}

function Measurements({ kind, result }: { kind: CircuitComponent["kind"]; result: ComponentResult }) {
  if (result.logic !== undefined) {
    const label = kind === "logic_probe" ? "القيمة المستقبلة" : kind === "logic_input" ? "قيمة المدخل" : "قيمة المخرج";
    return (
      <p className="flex items-center justify-between rounded-md border border-ok/30 bg-ok-soft px-3 py-2 text-sm">
        <span className="text-muted">{label}</span>
        <span className="font-mono text-lg font-bold">{result.logic === "X" ? "؟" : result.logic}</span>
      </p>
    );
  }
  // للمولد: نعرض الشدة التي يعطيها (الخارجة من القطب +) والاستطاعة التي يقدمها.
  const isSource = kind === "dc_source";
  let rows: [string, string][] = [
    ["الشدة I", formatSI(Math.abs(result.current), "A")],
    ["التوتر U", formatSI(Math.abs(result.voltage), "V")],
    [isSource ? "الاستطاعة المقدمة P" : "الاستطاعة الممتصة P", formatSI(Math.abs(result.power), "W")],
  ];
  // العناصر غير الخطية: حالتها والمقادير التي تحددها، مع جملة تشرح الحالة.
  let hint: string | null = null;
  if (result.diode) rows.unshift(["الحالة", MODE_LABELS[result.diode.mode]]);
  if (result.transistor) {
    const t = result.transistor;
    rows = [
      ["الحالة", MODE_LABELS[t.mode]],
      ["IB", formatSI(t.ib, "A")],
      ["IC", formatSI(t.ic, "A")],
      ["β × IB", formatSI(t.beta * t.ib, "A")],
      ["VBE", formatSI(t.vbe, "V")],
      ["VCE", formatSI(t.vce, "V")],
    ];
    hint =
      t.mode === "off"
        ? "VBE أقل من العتبة: لا يمر تيار في القاعدة، فلا يمر في المجمع."
        : t.mode === "active"
          ? "المنطقة الخطية: IC = β × IB."
          : "مشبع: β × IB أكبر من التيار الذي تسمح به الحمولة، فتحدد الحمولة IC و VCE ≈ VCEsat. شرط الإشباع: IB > IC / β.";
  }
  if (result.mosfet) {
    const m = result.mosfet;
    rows = [
      ["الحالة", MODE_LABELS[m.mode]],
      ["VGS", formatSI(m.vgs, "V")],
      ["عتبة Vth", formatSI(m.vth, "V")],
      ["ID", formatSI(m.id, "A")],
      ["VDS", formatSI(m.vds, "V")],
    ];
    hint = m.mode === "on" ? "VGS > Vth: القناة مفتوحة، فيمر التيار بين D و S. البوابة لا تأخذ تيارًا." : "VGS < Vth: لا قناة بين D و S.";
  }
  if (result.thyristor) {
    const t = result.thyristor;
    const optical = kind === "optotriac";
    rows = [
      ["الحالة", MODE_LABELS[t.mode]],
      ["التيار الرئيسي I", formatSI(t.i, "A")],
      [kind === "thyristor" ? "VAK" : "VA2A1", formatSI(t.u, "V")],
      [optical ? "شدة الثنائي الضوئي IF" : "تيار الزناد IG", formatSI(t.ig, "A")],
      [optical ? "شدة القدح IFT" : "تيار القدح IGT", formatSI(t.igt, "A")],
    ];
    hint =
      t.mode === "off"
        ? kind === "thyristor"
          ? "محصور: يقدح عندما يكون VAK > 0 ويصل إلى الزناد تيار IG ≥ IGT (نبضة قدح)."
          : "محصور: يقدح في الاتجاهين عندما يبلغ تيار التحكم عتبة القدح."
        : "مار: يبقى مارًّا دون تيار تحكم، حتى ينزل تياره الرئيسي إلى الصفر (الإطفاء الطبيعي عند نهاية النوبة).";
  }
  if (result.transformer) {
    const t = result.transformer;
    rows = [
      ["U1", formatSI(Math.abs(t.u1), "V")],
      ["I1", formatSI(Math.abs(t.i1), "A")],
      ["P1", formatSI(t.p1, "W")],
      ["U2", formatSI(Math.abs(t.u2), "V")],
      ["I2", formatSI(Math.abs(t.i2), "A")],
      ["P2", formatSI(t.p2, "W")],
    ];
    if (t.u1 > 0) rows.push(["U2 / U1", (Math.abs(t.u2) / Math.abs(t.u1)).toFixed(3)]);
    if (t.p1 > 1e-6 && t.p2 > 1e-6) rows.push(["المردود η = P2 / P1", `${((t.p2 / t.p1) * 100).toFixed(1)}%`]);
    hint = "القيم المنتجة والاستطاعات الفعالة على آخر دور كامل. الضياعات: P1 − P2 = ضياعات حديدية (Rf) + ضياعات بمفعول جول (Rs).";
  }
  if (result.wattmeter) {
    const w = result.wattmeter;
    rows = [
      ["الاستطاعة الفعالة P", formatSI(w.p, "W")],
      ["الاستطاعة الظاهرية S = U × I", formatSI(w.s, "VA")],
      ["معامل الاستطاعة cos φ = P / S", w.cosPhi.toFixed(3)],
      ["U", formatSI(w.u, "V")],
      ["I", formatSI(w.i, "A")],
    ];
    if (w.phi !== undefined && w.q !== undefined) {
      rows.push(["الزاوية φ بين u و i", `${w.phi.toFixed(1)}°`], ["الاستطاعة الارتكاسية Q = U I sin φ", formatSI(w.q, "var")]);
      hint =
        "φ: تأخر الشدة المقاسة عن التوتر المقاس، محسوب من أشعة فرينل على آخر دور كامل. إذا قاس الواطمتر توتر حمولة وشدتها: φ > 0 حمولة حثية، و φ < 0 سعوية. في طريقة الواطمترين لا تساوي φ هنا زاوية الحمولة، لأن الواطمتر يقيس توترًا مركبًا وتيار خط.";
    }
  }
  if (result.relay) {
    const r = result.relay;
    rows = [
      ["التماس", MODE_LABELS[r.closed ? "closed" : "open"]],
      ["شدة الوشيعة", formatSI(Math.abs(r.coilCurrent), "A")],
      ["شدة الإغلاق", formatSI(r.pullIn, "A")],
      ["توتر الوشيعة", formatSI(Math.abs(result.voltage), "V")],
    ];
  }
  if (result.brightness !== undefined) rows.push(["نسبة الإضاءة", `${Math.round(result.brightness * 100)}%`]);
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md border border-ok/30 bg-ok-soft px-3 py-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd dir="ltr" className="text-end font-mono font-semibold">
              {v}
            </dd>
          </div>
        ))}
      </dl>
      {hint && (
        <p className="mt-2 text-xs text-muted">
          <BidiText text={hint} />
        </p>
      )}
    </>
  );
}

function PropField({ def, value, onChange }: { def: PropDef; value: PropValue; onChange: (v: PropValue) => void }) {
  const [text, setText] = useState(() => (typeof value === "number" && def.type === "number" ? formatSI(value, def.unit) : ""));
  const [error, setError] = useState<string | null>(null);

  if (def.type === "boolean") {
    return (
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-xs font-semibold text-ink">{def.label}</legend>
        <div className="flex rounded-md border border-line p-0.5">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={value === v}
              onClick={() => onChange(v)}
              className={`flex-1 rounded px-2 py-1 text-sm ${value === v ? "bg-navy text-white" : "text-muted hover:text-ink"}`}
            >
              {v ? def.on : def.off}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }

  const commit = () => {
    const parsed = parseSI(text, def.unit);
    if (parsed === null) return setError("قيمة غير صالحة. مثال: 4.7k أو 100u");
    // الحدود نفسها التي يطبقها المحرك وقراءة الملفات (props.ts).
    const problem = checkNumber(def, parsed);
    if (problem) return setError(problem);
    setError(null);
    onChange(parsed);
    setText(formatSI(parsed, def.unit));
  };

  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-ink">
        {def.label} {def.unit && <span className="font-normal text-muted">({def.unit})</span>}
      </span>
      <input
        dir="ltr"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        aria-invalid={error !== null}
        className={`rounded-md border px-2 py-1.5 text-start text-sm ${error ? "border-warn" : "border-line focus:border-electric"} outline-none`}
      />
      {error && <span className="text-xs text-warn">{error}</span>}
      {def.hint && (
        <span className="text-xs text-muted">
          <BidiText text={def.hint} />
        </span>
      )}
    </label>
  );
}

function Help() {
  return (
    <div className="flex flex-col gap-2 text-xs text-muted">
      <h2 className="text-sm font-bold text-navy">طريقة الاستعمال</h2>
      <ul className="list-disc space-y-1 ps-4">
        <li>اختر عنصرًا من القائمة ثم انقر على اللوحة لوضعه.</li>
        <li>اسحب العنصر لتحريكه، وانقر عليه لتعديل قيمه.</li>
        <li>لرسم سلك: اسحب من طرف عنصر (الدائرة الصغيرة) إلى نقطة أخرى، أو اختر أداة «سلك» واسحب من أي نقطة.</li>
        <li>اسحب المساحة الفارغة لتحريك اللوحة، واستعمل عجلة الفأرة للتكبير.</li>
      </ul>
      <h3 className="mt-2 text-xs font-bold text-ink">اختصارات</h3>
      <ul className="space-y-0.5" dir="ltr">
        <li className="text-end"><kbd>R</kbd> تدوير · <kbd>Delete</kbd> حذف · <kbd>Esc</kbd> إلغاء</li>
        <li className="text-end"><kbd>Ctrl+Z</kbd> تراجع · <kbd>Ctrl+Y</kbd> إعادة · <kbd>W</kbd> سلك</li>
        <li className="text-end"><kbd>Ctrl+C</kbd> نسخ · <kbd>Ctrl+V</kbd> لصق · <kbd>Ctrl+D</kbd> تكرار</li>
        <li className="text-end"><kbd>Ctrl+S</kbd> حفظ في ملف · <kbd>Ctrl+O</kbd> فتح ملف</li>
      </ul>
      <p className="mt-1">الزر الأيمن على عنصر أو على اللوحة يعرض هذه الأوامر.</p>
    </div>
  );
}
