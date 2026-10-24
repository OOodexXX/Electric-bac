import type { ComponentKind } from "./catalog";
import type { CircuitComponent } from "./model";
import type { ComponentResult, Issue } from "./simulate";
import { formatSI } from "./units";

// العناصر غير الخطية بنماذج مثالية «بالحالات» (piecewise-linear): الثنائيات، الترانزستورات، والمرحل.
// في كل حالة يصبح العنصر خطيًا (منابع ومقاومات)، فيحله محرك التيار المستمر كالعادة. بعد الحل يتحقق
// كل عنصر من أن حالته متسقة مع التوترات والشدات، وإلا يقترح حالة أخرى (انظر solveAll في simulate.ts).
//
// النماذج المعروضة للطالب:
// - الثنائي: مار ⇒ توتره العتبة (0.7 V، و 2 V للـ LED). محصور ⇒ لا تيار. زينر عكسيًا ⇒ توتره Vz.
// - الترانزستور NPN: محصور (IB = IC = 0)، خطي (VBE = 0.7 V و IC = β × IB)، مشبع (VBE = 0.7 V و VCE = VCEsat).
// - دارلنغتون: مثل NPN بـ β = β1 × β2 و VBE = 2 × 0.7 V.
// - MOSFET (N، تعزيز): محصور إذا VGS < Vth، وإلا قاطعة مغلقة مقاومتها RDSon. البوابة بلا تيار.
// - المرحل: وشيعة مقاومتها ثابتة (بلا تحريض)، يُغلق تماسه عند 75 % من شدته الاسمية ويُفتح تحت 25 %.

// المنبع في الحالة «مار»: توتر ثابت مع مقاومة صغيرة جدًا (حيلة حسابية، كالأسلاك).
export const ON_RESISTANCE = 1e-3; // Ω
// التماس المغلق للمرحل: مثل السلك (CONDUCTOR_RESISTANCE في simulate.ts).
const CONTACT_RESISTANCE = 1e-4; // Ω
const CONTACT_MAX_CURRENT = 10; // A
const RELAY_PULL_IN = 0.75;
const RELAY_DROP_OUT = 0.25;
const V_TOL = 1e-6; // V
const I_TOL = 1e-9; // A

export type DiodeMode = "on" | "off" | "breakdown";
export type TransistorMode = "off" | "active" | "saturated";
export type MosfetMode = "off" | "on";
export type RelayMode = "open" | "closed";
export type SwitchingMode = DiodeMode | TransistorMode | MosfetMode | RelayMode;

export type TransistorInternals = { mode: TransistorMode; ib: number; ic: number; vbe: number; vce: number; beta: number };
export type MosfetInternals = { mode: MosfetMode; vgs: number; id: number; vds: number; vth: number };
export type RelayInternals = { closed: boolean; coilCurrent: number; pullIn: number };

// كتابة عنصر في معادلات العقد. i: تيار يُحقن في العقدة. vccs: تيار gm × (V(cp) − V(cn)) يخرج من from ويدخل to.
export type Stamp = {
  g: (a: number, b: number, g: number) => void;
  i: (node: number, value: number) => void;
  vccs: (from: number, to: number, cp: number, cn: number, gm: number) => void;
};

type Volts = (node: number) => number;

export type Handler = {
  initial: SwitchingMode;
  stamp: (c: CircuitComponent, t: number[], mode: SwitchingMode, s: Stamp) => void;
  // أزواج الأطراف الموصولة في هذه الحالة (لربط الأجزاء المعزولة بالمرجع).
  joins: (t: number[], mode: SwitchingMode) => [number, number][];
  // الحالة التي يجب الانتقال إليها، و by مقدار التناقض (لاختيار العنصر الأكثر تناقضًا أولًا).
  next: (c: CircuitComponent, t: number[], mode: SwitchingMode, V: Volts) => { mode: SwitchingMode; by: number } | null;
  result: (c: CircuitComponent, t: number[], mode: SwitchingMode, V: Volts) => { result: ComponentResult; warnings: Issue[] };
};

// أسماء الحالات كما تظهر للطالب (بطاقة على اللوحة ولوحة الخصائص).
export const MODE_LABELS: Record<SwitchingMode, string> = {
  on: "مار",
  off: "محصور",
  breakdown: "منطقة زينر",
  active: "خطي",
  saturated: "مشبع",
  open: "مفتوح",
  closed: "مغلق",
};
// قيمة البطاقة: 1 للحالة الموصلة، 0 للحالة المحصورة.
const stateReading = (mode: SwitchingMode) => ({
  value: mode === "off" || mode === "open" ? 0 : 1,
  unit: "",
  text: MODE_LABELS[mode],
});

const clean = (v: number) => (Math.abs(v) < I_TOL ? 0 : v);
const cleanV = (v: number) => (Math.abs(v) < 1e-3 ? 0 : v);
const num = (c: CircuitComponent, key: string) => c.props[key] as number;

// مصدر توتر v من a إلى b (V(a) − V(b) = v) عبر ON_RESISTANCE.
function source(s: Stamp, a: number, b: number, v: number) {
  const g = 1 / ON_RESISTANCE;
  s.g(a, b, g);
  s.i(a, g * v);
  s.i(b, -g * v);
}

// ---------- الثنائيات ----------

const diode: Handler = {
  initial: "off",
  stamp(c, [a, k], mode, s) {
    if (mode === "on") source(s, a, k, num(c, "threshold"));
    if (mode === "breakdown") source(s, k, a, num(c, "zenerVoltage"));
  },
  joins: ([a, k], mode) => (mode === "off" ? [] : [[a, k]]),
  next(c, [a, k], mode, V) {
    const u = V(a) - V(k);
    const vf = num(c, "threshold");
    const vz = c.kind === "zener" ? num(c, "zenerVoltage") : Infinity;
    if (mode === "on" && u < vf - V_TOL) return { mode: "off", by: vf - u };
    if (mode === "breakdown" && -u < vz - V_TOL) return { mode: "off", by: vz + u };
    if (mode === "off" && u > vf + V_TOL) return { mode: "on", by: u - vf };
    if (mode === "off" && -u > vz + V_TOL) return { mode: "breakdown", by: -u - vz };
    return null;
  },
  result(c, [a, k], mode, V) {
    const u = V(a) - V(k);
    let current = 0;
    if (mode === "on") current = (u - num(c, "threshold")) / ON_RESISTANCE;
    if (mode === "breakdown") current = (u + num(c, "zenerVoltage")) / ON_RESISTANCE;
    current = clean(current);
    const voltage = cleanV(u);
    // ثنائي «مار» في فرع معزول لا يمر فيه تيار: نعرضه محصورًا، فالحالتان متكافئتان هنا.
    const shown: DiodeMode = current === 0 ? "off" : (mode as DiodeMode);
    const result: ComponentResult = { current, voltage, power: voltage * current, diode: { mode: shown } };
    // الـ LED يُظهر حالته بإضاءته؛ الثنائيات الأخرى ببطاقة.
    if (c.kind !== "led") result.reading = stateReading(shown);
    const warnings: Issue[] = [];
    if (c.kind === "led") {
      const rated = num(c, "ratedCurrent");
      result.brightness = Math.max(0, current / rated);
      if (current > rated * 1.1) {
        warnings.push({
          code: "led-overload",
          message: `الثنائي الضوئي ${c.label} يمر فيه ${formatSI(current, "A")}، أكثر من شدته الاسمية ${formatSI(rated, "A")}. في الواقع يحترق: أضف مقاومة حماية على التسلسل، R = (E − Vf) / I.`,
          componentIds: [c.id],
        });
      }
    } else if (c.kind === "diode" && Math.abs(current) > num(c, "maxCurrent")) {
      warnings.push({
        code: "diode-overload",
        message: `الثنائي ${c.label} يمر فيه ${formatSI(Math.abs(current), "A")}، أكثر مما يتحمله (${formatSI(num(c, "maxCurrent"), "A")}). في الواقع يحترق: أضف مقاومة تحدّ الشدة.`,
        componentIds: [c.id],
      });
    }
    return { result, warnings };
  },
};

// ---------- الترانزستور ثنائي القطبية (NPN ودارلنغتون) ----------
// الأطراف: B (0)، C (1)، E (2).

function bjtParams(c: CircuitComponent) {
  if (c.kind === "darlington") {
    return { beta: num(c, "beta1") * num(c, "beta2"), vbe: 2 * num(c, "vbe"), vceSat: num(c, "vceSat") };
  }
  return { beta: num(c, "beta"), vbe: num(c, "vbe"), vceSat: num(c, "vceSat") };
}

function bjtCurrents(c: CircuitComponent, [b, col, e]: number[], mode: SwitchingMode, V: Volts) {
  const { beta, vbe, vceSat } = bjtParams(c);
  const ib = mode === "off" ? 0 : (V(b) - V(e) - vbe) / ON_RESISTANCE;
  const ic = mode === "active" ? beta * ib : mode === "saturated" ? (V(col) - V(e) - vceSat) / ON_RESISTANCE : 0;
  return { ib, ic, beta, vbe, vceSat };
}

const bjt: Handler = {
  initial: "off",
  stamp(c, [b, col, e], mode, s) {
    if (mode === "off") return;
    const { beta, vbe, vceSat } = bjtParams(c);
    source(s, b, e, vbe);
    if (mode === "saturated") source(s, col, e, vceSat);
    if (mode === "active") {
      // IC = β × IB = β × (V(B) − V(E) − VBE) / R، من C إلى E.
      const gm = beta / ON_RESISTANCE;
      s.vccs(col, e, b, e, gm);
      s.i(col, gm * vbe);
      s.i(e, -gm * vbe);
    }
  },
  joins: ([b, col, e], mode) => (mode === "off" ? [] : mode === "saturated" ? [[b, e], [col, e]] : [[b, e]]),
  next(c, t, mode, V) {
    const [b, col, e] = t;
    const { ib, ic, beta, vbe, vceSat } = bjtCurrents(c, t, mode, V);
    const vbeNow = V(b) - V(e);
    const vce = V(col) - V(e);
    if (mode === "off") return vbeNow > vbe + V_TOL ? { mode: "active", by: vbeNow - vbe } : null;
    if (ib < -I_TOL) return { mode: "off", by: -ib * ON_RESISTANCE };
    if (mode === "active" && vce < vceSat - V_TOL) return { mode: "saturated", by: vceSat - vce };
    // مشبع لكن تيار القاعدة لا يكفي لهذا التيار (IC > β × IB)، أو التيار معكوس: خطي.
    if (mode === "saturated" && (ic > beta * ib + I_TOL || ic < -I_TOL)) return { mode: "active", by: Math.abs(ic - beta * ib) * ON_RESISTANCE };
    return null;
  },
  result(c, t, mode, V) {
    const [b, col, e] = t;
    const { ib, ic, beta } = bjtCurrents(c, t, mode, V);
    const IB = clean(ib);
    const IC = clean(ic);
    const shownMode: TransistorMode = IB === 0 && IC === 0 ? "off" : (mode as TransistorMode);
    const vbe = cleanV(V(b) - V(e));
    const vce = cleanV(V(col) - V(e));
    const result: ComponentResult = {
      current: IC,
      voltage: vce,
      power: vce * IC + vbe * IB,
      transistor: { mode: shownMode, ib: IB, ic: IC, vbe, vce, beta },
      reading: stateReading(shownMode),
    };
    const warnings: Issue[] = [];
    if (Math.abs(IC) > num(c, "maxCurrent")) {
      warnings.push({
        code: "transistor-overload",
        message: `الترانزستور ${c.label}: IC = ${formatSI(Math.abs(IC), "A")}، أكثر مما يتحمله (${formatSI(num(c, "maxCurrent"), "A")}). في الواقع يتلف: أضف حمولة أو مقاومة في دارة المجمع.`,
        componentIds: [c.id],
      });
    }
    return { result, warnings };
  },
};

// ---------- الترانزستور MOSFET بقناة N (تعزيز) ----------
// الأطراف: G (0)، D (1)، S (2).

const mosfet: Handler = {
  initial: "off",
  stamp(c, [, d, src], mode, s) {
    if (mode === "on") s.g(d, src, 1 / num(c, "rdsOn"));
  },
  joins: ([, d, src], mode) => (mode === "on" ? [[d, src]] : []),
  next(c, [g, , src], mode, V) {
    const vgs = V(g) - V(src);
    const vth = num(c, "vth");
    if (mode === "off" && vgs > vth + V_TOL) return { mode: "on", by: vgs - vth };
    if (mode === "on" && vgs < vth - V_TOL) return { mode: "off", by: vth - vgs };
    return null;
  },
  result(c, [g, d, src], mode, V) {
    const vds = cleanV(V(d) - V(src));
    const id = mode === "on" ? clean((V(d) - V(src)) / num(c, "rdsOn")) : 0;
    const result: ComponentResult = {
      current: id,
      voltage: vds,
      power: vds * id,
      mosfet: { mode: mode as MosfetMode, vgs: cleanV(V(g) - V(src)), id, vds, vth: num(c, "vth") },
      reading: stateReading(mode),
    };
    const warnings: Issue[] = [];
    if (Math.abs(id) > num(c, "maxCurrent")) {
      warnings.push({
        code: "transistor-overload",
        message: `الترانزستور ${c.label}: ID = ${formatSI(Math.abs(id), "A")}، أكثر مما يتحمله (${formatSI(num(c, "maxCurrent"), "A")}).`,
        componentIds: [c.id],
      });
    }
    return { result, warnings };
  },
};

// ---------- المرحل ----------
// الأطراف: A1 (0)، A2 (1) للوشيعة، و 13 (2)، 14 (3) للتماس المفتوح في الراحة.

const coilCurrent = (c: CircuitComponent, [a1, a2]: number[], V: Volts) => (V(a1) - V(a2)) / num(c, "coilResistance");
const ratedCoilCurrent = (c: CircuitComponent) => num(c, "ratedVoltage") / num(c, "coilResistance");

const relay: Handler = {
  initial: "open",
  stamp(c, [a1, a2, k1, k2], mode, s) {
    s.g(a1, a2, 1 / num(c, "coilResistance"));
    if (mode === "closed") s.g(k1, k2, 1 / CONTACT_RESISTANCE);
  },
  joins: ([a1, a2, k1, k2], mode) => (mode === "closed" ? [[a1, a2], [k1, k2]] : [[a1, a2]]),
  next(c, t, mode, V) {
    const i = Math.abs(coilCurrent(c, t, V));
    const rated = ratedCoilCurrent(c);
    if (mode === "open" && i >= RELAY_PULL_IN * rated) return { mode: "closed", by: i - RELAY_PULL_IN * rated };
    if (mode === "closed" && i < RELAY_DROP_OUT * rated) return { mode: "open", by: RELAY_DROP_OUT * rated - i };
    return null;
  },
  result(c, t, mode, V) {
    const [a1, a2, k1, k2] = t;
    const current = clean(coilCurrent(c, t, V));
    const voltage = cleanV(V(a1) - V(a2));
    const contact = mode === "closed" ? (V(k1) - V(k2)) / CONTACT_RESISTANCE : 0;
    const result: ComponentResult = {
      current,
      voltage,
      power: voltage * current,
      relay: { closed: mode === "closed", coilCurrent: current, pullIn: RELAY_PULL_IN * ratedCoilCurrent(c) },
      reading: stateReading(mode),
    };
    const warnings: Issue[] = [];
    if (Math.abs(contact) > CONTACT_MAX_CURRENT) {
      warnings.push({
        code: "relay-overload",
        message: `تماس المرحل ${c.label} يمر فيه ${formatSI(Math.abs(contact), "A")}، أكثر مما يتحمله (${CONTACT_MAX_CURRENT} A). هل التماس يقصر المولد مباشرة؟`,
        componentIds: [c.id],
      });
    }
    return { result, warnings };
  },
};

export const SWITCHING: Partial<Record<ComponentKind, Handler>> = {
  diode,
  led: diode,
  zener: diode,
  npn: bjt,
  darlington: bjt,
  nmos: mosfet,
  relay,
};

// مدخل التحكم في الترانزستورات (القاعدة أو البوابة): الطرف 0.
export const CONTROL_PIN: Partial<Record<ComponentKind, string>> = { npn: "B", darlington: "B", nmos: "G" };
