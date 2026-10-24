import { getDef } from "./catalog";
import { pointKey, terminalPoints, type Circuit, type CircuitComponent, type Point } from "./model";
import type { LogicValue } from "./logic";
import { formatSI } from "./units";

// محرك التيار المستمر: التحليل العقدي المعدّل (MNA).
// المجاهيل: جهد كل عقدة (ما عدا المرجع) وتيار كل مولد جهد.
// المعادلات: قانون العقد لكيرشوف في كل عقدة، و V+ − V− = E لكل مولد.
//
// النموذج المثالي المستعمل (يُعرض للطالب):
// - المولد مثالي (بلا مقاومة داخلية).
// - الأسلاك والقاطعة المغلقة والأمبيرمتر: مقاومة صغيرة جدًا (CONDUCTOR_RESISTANCE)
//   بدل الصفر، حتى نستطيع حساب التيار في كل سلك دون أن يصبح النظام مستحيل الحل.
// - الفولطمتر: مقاومة لانهائية.
// - المصباح: مقاومة ثابتة R = U²/P من قيمه الاسمية.

export const CONDUCTOR_RESISTANCE = 1e-4; // Ω
const ZERO_CURRENT = 1e-9; // A: أقل من 1 nA يُعتبر صفرًا (بقايا التقريب الحسابي).

export type IssueCode =
  | "unsupported"
  | "short"
  | "no-source"
  | "shorted-component"
  | "lamp-overload"
  | "unsolvable"
  | "mixed"
  | "logic-conflict"
  | "logic-unstable"
  | "logic-floating"
  | "logic-forbidden";
export type Issue = { code: IssueCode; message: string; componentIds: string[] };

export type Reading = { value: number; unit: string; text: string };

export type ComponentResult = {
  // التيار الداخل إلى العنصر من طرفه الأول والخارج من طرفه الثاني (بالأمبير).
  current: number;
  // V(الطرف الأول) − V(الطرف الثاني).
  voltage: number;
  // الاستطاعة الممتصة (سالبة للمولد الذي يعطي طاقة).
  power: number;
  // للمصباح: نسبة الاستطاعة الفعلية إلى الاسمية.
  brightness?: number;
  // لأجهزة القياس.
  reading?: Reading;
  // لعناصر المنطق: القيمة المنطقية (مخرج البوابة، أو ما يراه المبيّن).
  logic?: LogicValue;
};

// حالة العناصر التخزينية بين خطوتين زمنيتين: توتر كل مكثفة وتيار كل وشيعة.
export type DcState = { capVoltage: Record<string, number>; indCurrent: Record<string, number> };
export const EMPTY_DC_STATE: DcState = { capVoltage: {}, indCurrent: {} };
// المحاكاة مع الزمن: الحالة السابقة وطول الخطوة dt بالثانية.
export type TransientOptions = { state: DcState; dt: number };

export type SimulationOk = {
  ok: true;
  warnings: Issue[];
  components: Record<string, ComponentResult>;
  // التيار في كل سلك، موجب إذا جرى من a إلى b.
  wires: Record<string, number>;
  // في المحاكاة مع الزمن: الحالة بعد هذه الخطوة.
  state: DcState;
  voltageAt: (p: Point) => number;
};

export type SimulationError = { ok: false; errors: Issue[]; warnings: Issue[] };

export type SimulationResult = SimulationOk | SimulationError;

// العناصر التي تتصرف كناقل مثالي في حالتها الحالية.
function isConductor(c: CircuitComponent): boolean {
  switch (c.kind) {
    case "switch":
      return c.props.closed === true;
    case "push_button":
      return c.props.pressed === true;
    case "ammeter":
    case "wattmeter": // الوشيعة الأمبيرمترية (I1 → I2) موصولة على التسلسل
      return true;
    default:
      return false;
  }
}

function resistanceOf(c: CircuitComponent): number | null {
  switch (c.kind) {
    case "resistor":
    case "rheostat":
      return c.props.resistance as number;
    case "lamp": {
      const u = c.props.ratedVoltage as number;
      const p = c.props.ratedPower as number;
      return (u * u) / p;
    }
    default:
      return isConductor(c) ? CONDUCTOR_RESISTANCE : null;
  }
}

class UnionFind {
  private parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(i: number): number {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]];
      i = this.parent[i];
    }
    return i;
  }
  union(a: number, b: number) {
    this.parent[this.find(a)] = this.find(b);
  }
}

// حل نظام خطي بطريقة غاوس مع اختيار المحور الجزئي. يُرجع null إذا كان النظام شاذًا.
export function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    if (Math.abs(M[pivot][col]) < 1e-18) return null;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / M[col][col];
      if (f === 0) continue;
      for (let k = col; k <= n; k++) M[r][k] -= f * M[col][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

const clean = (v: number) => (Math.abs(v) < ZERO_CURRENT ? 0 : v);
// أقل من 1 mV يُعرض صفرًا: هو أثر المقاومة الحسابية الصغيرة للأسلاك، لا توتر حقيقي.
const cleanVoltage = (v: number) => (Math.abs(v) < 1e-3 ? 0 : v);

// بدون transient: النظام الدائم (المكثفة دارة مفتوحة، الوشيعة سلك).
// مع transient: خطوة زمنية بطريقة أويلر العكسية (مستقرة دائمًا):
//   المكثفة: i = C (u − u₀) / dt  ⇐ ناقلية C/dt مع منبع تيار.
//   الوشيعة: i = i₀ + (dt / L) u  ⇐ ناقلية dt/L مع منبع تيار.
export function simulate(circuit: Circuit, transient?: TransientOptions): SimulationResult {
  // الوشيعة في النظام الدائم ناقل مثالي.
  const conducts = (c: CircuitComponent) => isConductor(c) || (c.kind === "inductor" && !transient);
  const rOf = (c: CircuitComponent) => (c.kind === "inductor" && !transient ? CONDUCTOR_RESISTANCE : resistanceOf(c));
  const reactive = (c: CircuitComponent) => !!transient && (c.kind === "capacitor" || c.kind === "inductor");
  const errors: Issue[] = [];
  const warnings: Issue[] = [];

  const unsupported = circuit.components.filter((c) => getDef(c.kind).simulation !== "dc");
  if (unsupported.length > 0) {
    errors.push({
      code: "unsupported",
      message: `هذه العناصر لا يحاكيها المحرك بعد: ${unsupported.map((c) => c.label).join("، ")}. احذفها لتشغيل الدارة.`,
      componentIds: unsupported.map((c) => c.id),
    });
    return { ok: false, errors, warnings };
  }

  // ---------- العقد: كل نقطة هي طرف سلك أو طرف عنصر ----------
  const index = new Map<string, number>();
  const nodeOf = (p: Point) => {
    const k = pointKey(p);
    if (!index.has(k)) index.set(k, index.size);
    return index.get(k)!;
  };
  for (const w of circuit.wires) {
    nodeOf(w.a);
    nodeOf(w.b);
  }
  const terminals = new Map<string, number[]>();
  for (const c of circuit.components) terminals.set(c.id, terminalPoints(c).map(nodeOf));
  const n = index.size;

  // ---------- كشف الدارة القصيرة: عقد متصلة بنواقل فقط ----------
  const conductive = new UnionFind(n);
  for (const w of circuit.wires) conductive.union(nodeOf(w.a), nodeOf(w.b));
  for (const c of circuit.components) {
    const t = terminals.get(c.id)!;
    if (conducts(c)) conductive.union(t[0], t[1]);
  }
  const grounds = circuit.components.filter((c) => c.kind === "ground");
  for (const g of grounds.slice(1)) conductive.union(terminals.get(g.id)![0], terminals.get(grounds[0].id)![0]);

  const sources = circuit.components.filter((c) => c.kind === "dc_source");
  for (const s of sources) {
    const [plus, minus] = terminals.get(s.id)!;
    if (conductive.find(plus) === conductive.find(minus)) {
      errors.push({
        code: "short",
        message: `دارة قصيرة! قطبا المولد ${s.label} موصولان مباشرة بأسلاك أو بقاطعة مغلقة أو بأمبيرمتر، دون أي مستقبل بينهما. نظريًا تصبح الشدة لانهائية، وفي الواقع يتلف المولد أو يحترق السلك.`,
        componentIds: [s.id],
      });
    }
  }
  if (errors.length > 0) return { ok: false, errors, warnings };

  for (const c of circuit.components) {
    if (c.kind === "ground" || c.kind === "dc_source" || c.kind === "switch" || c.kind === "push_button") continue;
    if (conducts(c)) continue;
    const t = terminals.get(c.id)!;
    if (t.length >= 2 && t.every((node) => conductive.find(node) === conductive.find(t[0]))) {
      warnings.push({
        code: "shorted-component",
        message: `العنصر ${c.label} مقصور: طرفاه موصولان بسلك، فلا يمر فيه أي تيار.`,
        componentIds: [c.id],
      });
    }
  }

  if (sources.length === 0) {
    warnings.push({ code: "no-source", message: "لا يوجد مولد في الدارة، فلا يمر أي تيار.", componentIds: [] });
  }

  // ---------- المرجع (0 V) ----------
  let reference = 0;
  if (grounds.length > 0) reference = terminals.get(grounds[0].id)![0];
  else if (sources.length > 0) reference = terminals.get(sources[0].id)![1];

  // ---------- بناء المصفوفة ----------
  const col = (node: number) => (node === reference ? -1 : node < reference ? node : node - 1);
  const size = (n > 0 ? n - 1 : 0) + sources.length;
  const A = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const rhs = new Array<number>(size).fill(0);

  const stampConductance = (a: number, b: number, g: number) => {
    const ia = col(a);
    const ib = col(b);
    if (ia >= 0) A[ia][ia] += g;
    if (ib >= 0) A[ib][ib] += g;
    if (ia >= 0 && ib >= 0) {
      A[ia][ib] -= g;
      A[ib][ia] -= g;
    }
  };

  // الأجزاء المعزولة عن المرجع (فولطمتر غير موصول، جزء خلف قاطعة مفتوحة...) تُربط بالمرجع
  // في نقطة واحدة فقط. لا يمر تيار في هذا الربط لأنه لا يوجد مسار عودة، فلا يتغير أي تيار حقيقي.
  const islands = new UnionFind(n);
  for (const w of circuit.wires) islands.union(nodeOf(w.a), nodeOf(w.b));
  for (const c of circuit.components) {
    const t = terminals.get(c.id)!;
    if (rOf(c) !== null || c.kind === "dc_source" || reactive(c)) islands.union(t[0], t[1]);
    if (c.kind === "ground") islands.union(t[0], reference);
  }
  const tied = new Set([islands.find(reference)]);
  for (let node = 0; node < n; node++) {
    const root = islands.find(node);
    if (tied.has(root)) continue;
    tied.add(root);
    stampConductance(node, reference, 1);
  }

  for (const w of circuit.wires) stampConductance(nodeOf(w.a), nodeOf(w.b), 1 / CONDUCTOR_RESISTANCE);
  for (const g of grounds.slice(1)) {
    stampConductance(terminals.get(g.id)![0], reference, 1 / CONDUCTOR_RESISTANCE);
  }
  const addRhs = (node: number, value: number) => {
    if (col(node) >= 0) rhs[col(node)] += value;
  };
  for (const c of circuit.components) {
    const [a, b] = terminals.get(c.id)!;
    if (reactive(c)) {
      if (c.kind === "capacitor") {
        const g = (c.props.capacitance as number) / transient!.dt;
        const u0 = transient!.state.capVoltage[c.id] ?? 0;
        stampConductance(a, b, g);
        addRhs(a, g * u0);
        addRhs(b, -g * u0);
      } else {
        const g = transient!.dt / (c.props.inductance as number);
        const i0 = transient!.state.indCurrent[c.id] ?? 0;
        stampConductance(a, b, g);
        addRhs(a, -i0);
        addRhs(b, i0);
      }
      continue;
    }
    const r = rOf(c);
    if (r === null) continue;
    stampConductance(a, b, 1 / r);
  }
  sources.forEach((s, j) => {
    const [plus, minus] = terminals.get(s.id)!;
    const k = n - 1 + j;
    // التيار المجهول i يدخل المولد من القطب + ويخرج من القطب −.
    if (col(plus) >= 0) {
      A[col(plus)][k] += 1;
      A[k][col(plus)] += 1;
    }
    if (col(minus) >= 0) {
      A[col(minus)][k] -= 1;
      A[k][col(minus)] -= 1;
    }
    rhs[k] = s.props.voltage as number;
  });

  const x = size > 0 ? solveLinear(A, rhs) : [];
  if (!x) {
    errors.push({
      code: "unsolvable",
      message: "تعذر حل الدارة. غالبًا يوجد مولدان موصولان على التفرع مباشرة بجهدين مختلفين.",
      componentIds: sources.map((s) => s.id),
    });
    return { ok: false, errors, warnings };
  }

  const V = (node: number) => (col(node) < 0 ? 0 : x[col(node)]);

  // ---------- النتائج ----------
  const components: Record<string, ComponentResult> = {};
  const state: DcState = { capVoltage: {}, indCurrent: {} };
  for (const c of circuit.components) {
    const t = terminals.get(c.id)!;
    const voltage = t.length >= 2 ? V(t[0]) - V(t[1]) : 0;
    let current = 0;
    if (c.kind === "dc_source") current = x[n - 1 + sources.indexOf(c)];
    else if (reactive(c) && c.kind === "capacitor") {
      current = ((c.props.capacitance as number) / transient!.dt) * (voltage - (transient!.state.capVoltage[c.id] ?? 0));
    } else if (reactive(c)) {
      current = (transient!.state.indCurrent[c.id] ?? 0) + (transient!.dt / (c.props.inductance as number)) * voltage;
    } else {
      const r = rOf(c);
      if (r !== null) current = voltage / r;
    }
    if (c.kind === "capacitor") state.capVoltage[c.id] = voltage;
    if (c.kind === "inductor") state.indCurrent[c.id] = current;
    current = clean(current);
    // الناقل المثالي (قاطعة مغلقة، أمبيرمتر): التوتر والاستطاعة صفر. المقاومة الصغيرة جدًا حيلة حسابية فقط.
    const shownVoltage = conducts(c) ? 0 : cleanVoltage(voltage);
    const result: ComponentResult = { current, voltage: shownVoltage, power: shownVoltage * current };

    if (c.kind === "lamp") {
      const rated = c.props.ratedPower as number;
      result.brightness = Math.max(0, result.power / rated);
      if (result.power > rated * 1.1) {
        warnings.push({
          code: "lamp-overload",
          message: `المصباح ${c.label} يستقبل ${formatSI(result.power, "W")}، أكثر من استطاعته الاسمية ${formatSI(rated, "W")}. في الواقع قد يحترق.`,
          componentIds: [c.id],
        });
      }
    }
    if (c.kind === "ammeter") result.reading = { value: current, unit: "A", text: formatSI(current, "A") };
    if (c.kind === "voltmeter") result.reading = { value: shownVoltage, unit: "V", text: formatSI(shownVoltage, "V") };
    if (c.kind === "capacitor") result.reading = { value: shownVoltage, unit: "V", text: `u = ${formatSI(shownVoltage, "V")}` };
    if (c.kind === "inductor") result.reading = { value: current, unit: "A", text: `i = ${formatSI(current, "A")}` };
    if (c.kind === "wattmeter") {
      // الوشيعة الفولطمترية (U1 − U2) بمقاومة لانهائية: P = U × I.
      const u = cleanVoltage(V(t[2]) - V(t[3]));
      result.voltage = u;
      result.power = u * current;
      result.reading = { value: result.power, unit: "W", text: formatSI(result.power, "W") };
    }
    components[c.id] = result;
  }

  const wires: Record<string, number> = {};
  for (const w of circuit.wires) wires[w.id] = clean((V(nodeOf(w.a)) - V(nodeOf(w.b))) / CONDUCTOR_RESISTANCE);

  return {
    ok: true,
    warnings,
    components,
    wires,
    state,
    voltageAt: (p) => (index.has(pointKey(p)) ? V(index.get(pointKey(p))!) : 0),
  };
}
