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
// - المؤقت NE555: نموذج سلوكي لبنيته الداخلية (انظر simulateTimer أدناه).

export const CONDUCTOR_RESISTANCE = 1e-4; // Ω

// NE555: مجزئ داخلي من ثلاث مقاومات 5 kΩ بين VCC و GND، يعطي CV = ⅔ VCC و ⅓ VCC.
export const TIMER_DIVIDER_RESISTANCE = 5000; // Ω
// المخرج والترانزستور المفرّغ شبه مثاليين: مقاومة صغيرة بدل ناقل تام.
export const TIMER_OUTPUT_RESISTANCE = 1; // Ω
export const TIMER_DISCHARGE_RESISTANCE = 1; // Ω
// RST يُفعّل (تصفير) تحت هذا التوتر بالنسبة لـ GND.
export const TIMER_RESET_VOLTAGE = 0.7; // V
// الثنائي المار: منبع توتر بقيمة العتبة مع مقاومة صغيرة جدًا (حيلة حسابية، كالأسلاك).
export const DIODE_ON_RESISTANCE = 1e-3; // Ω
const DIODE_TOLERANCE = 1e-6; // V

const isDiode = (c: CircuitComponent) => c.kind === "diode" || c.kind === "led" || c.kind === "zener";
const threshold = (c: CircuitComponent) => c.props.threshold as number;
// مجال التغذية في وثيقة الصانع.
const TIMER_SUPPLY_RANGE = [4.5, 16] as const; // V
const ZERO_CURRENT = 1e-9; // A: أقل من 1 nA يُعتبر صفرًا (بقايا التقريب الحسابي).

export type IssueCode =
  | "unsupported"
  | "short"
  | "no-source"
  | "shorted-component"
  | "lamp-overload"
  | "unsolvable"
  | "logic-conflict"
  | "logic-unstable"
  | "logic-floating"
  | "logic-forbidden"
  | "timer-floating"
  | "timer-supply"
  | "timer-unstable"
  | "bridge-overload"
  | "bridge-overvoltage"
  | "bridge-floating"
  | "diode-overload"
  | "led-overload"
  | "diode-unstable";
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
  // للمؤقت NE555: ما يحدث داخله.
  timer?: TimerInternals;
  // للثنائيات: الحالة التي حُلّت بها الدارة.
  diode?: { mode: DiodeMode };
};

// الثنائي المثالي بالحالات: مار (توتر العتبة)، محصور (لا تيار)، أو منطقة زينر (توتر Vz عكسيًا).
export type DiodeMode = "on" | "off" | "breakdown";

export type TimerInternals = {
  // المقارن الأول: TRIG < ⅓ VCC (بدقة: < CV / 2) ⇒ يضبط القلاب (S).
  trigger: boolean;
  // المقارن الثاني: THR > ⅔ VCC (بدقة: > CV) ⇒ يصفّر القلاب (R).
  threshold: boolean;
  // RST موصول بـ GND (أو المؤقت بلا تغذية).
  reset: boolean;
  // مخرج القلاب = حالة OUT.
  q: boolean;
  // الترانزستور المفرّغ مشبع (DIS موصول بـ GND) عندما Q = 0.
  discharge: boolean;
  // التوترات بالنسبة لـ GND، لعرض ما يقارنه كل مقارن.
  voltages: { supply: number; trig: number; thr: number; lowThreshold: number; highThreshold: number; rst: number };
  // مداخل غير موصولة (تُعتبر غير مفعّلة).
  floating: { trig: boolean; thr: boolean; rst: boolean };
};

// حالة العناصر التخزينية بين خطوتين زمنيتين: توتر كل مكثفة وتيار كل وشيعة،
// وحالة القلاب الداخلي لكل مؤقت NE555 (غيابها = 0، أي فرض التصفير عند التشغيل).
export type DcState = {
  capVoltage: Record<string, number>;
  indCurrent: Record<string, number>;
  latch?: Record<string, boolean>;
  // آخر حالة لكل ثنائي: تخمين أول للخطوة التالية (لا يغيّر النتيجة، يسرّع الحل فقط).
  diodes?: Record<string, DiodeMode>;
};
export const EMPTY_DC_STATE: DcState = { capVoltage: {}, indCurrent: {} };
// المحاكاة مع الزمن: الحالة السابقة وطول الخطوة dt بالثانية.
export type TransientOptions = { state: DcState; dt: number };

// الجسر مع محرك المنطق (انظر mixed.ts): مخرج منطقي يفرض توترًا على نقطة بالنسبة للمرجع،
// عبر مقاومة صغيرة (مكافئ نورتون، فلا مجاهيل إضافية).
export type Drive = { point: Point; voltage: number; resistance: number };
export type Bridge = { drives: Drive[] };

export type SimulationOk = {
  ok: true;
  warnings: Issue[];
  components: Record<string, ComponentResult>;
  // التيار في كل سلك، موجب إذا جرى من a إلى b.
  wires: Record<string, number>;
  // في المحاكاة مع الزمن: الحالة بعد هذه الخطوة.
  state: DcState;
  voltageAt: (p: Point) => number;
  // نقطة غير مربوطة بالمرجع بأي عنصر (سلك خلف قاطعة مفتوحة، دارة بلا أرضي مشترك): توترها غير محدد.
  floatingAt: (p: Point) => boolean;
  // التيار الذي يقدمه كل منبع من bridge.drives (بالترتيب)، موجب إذا خرج من المنبع.
  drives: number[];
};

export type SimulationError = { ok: false; errors: Issue[]; warnings: Issue[] };

export type SimulationResult = SimulationOk | SimulationError;

// مرابط NE555 بترتيبها في catalog.ts.
const TIMER_PINS = getDef("timer555").terminals;
const pinIndex = (name: string) => TIMER_PINS.findIndex((t) => t.name === name);
const PIN = {
  trig: pinIndex("TRIG"),
  thr: pinIndex("THR"),
  dis: pinIndex("DIS"),
  out: pinIndex("OUT"),
  rst: pinIndex("RST"),
  cv: pinIndex("CV"),
  vcc: pinIndex("VCC"),
  gnd: pinIndex("GND"),
};

// تيارات مرابط المؤقت من نموذجه الداخلي، والاستطاعة التي يمتصها (مجموع V × I الداخل من كل مربط).
// current = تيار التغذية الداخل من VCC، و voltage = توتر المخرج بالنسبة لـ GND.
function timerResult(c: CircuitComponent, t: number[], V: (node: number) => number, q: boolean): ComponentResult {
  const v = (pin: number) => V(t[pin]);
  const into: number[] = new Array(t.length).fill(0);
  const branch = (from: number, to: number, r: number) => {
    const i = (v(from) - v(to)) / r;
    into[from] += i;
    into[to] -= i;
  };
  branch(PIN.vcc, PIN.cv, TIMER_DIVIDER_RESISTANCE);
  branch(PIN.cv, PIN.gnd, 2 * TIMER_DIVIDER_RESISTANCE);
  branch(PIN.out, q ? PIN.vcc : PIN.gnd, TIMER_OUTPUT_RESISTANCE);
  if (!q) branch(PIN.dis, PIN.gnd, TIMER_DISCHARGE_RESISTANCE);
  const out = cleanVoltage(v(PIN.out) - v(PIN.gnd));
  return {
    current: clean(into[PIN.vcc]),
    voltage: out,
    power: into.reduce((p, i, pin) => p + i * v(pin), 0),
    reading: { value: out, unit: "V", text: `OUT = ${formatSI(out, "V")}` },
  };
}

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
export function simulate(circuit: Circuit, transient?: TransientOptions, bridge?: Bridge): SimulationResult {
  const drives = bridge?.drives ?? [];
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
  const driveNodes = drives.map((d) => nodeOf(d.point));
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

  if (sources.length === 0 && drives.length === 0) {
    warnings.push({ code: "no-source", message: "لا يوجد مولد في الدارة، فلا يمر أي تيار.", componentIds: [] });
  }

  // ---------- المرجع (0 V) ----------
  let reference = 0;
  if (grounds.length > 0) reference = terminals.get(grounds[0].id)![0];
  else if (sources.length > 0) reference = terminals.get(sources[0].id)![1];

  // ---------- المؤقتات NE555: مداخل غير موصولة ----------
  const timers = circuit.components.filter((c) => c.kind === "timer555");
  // عدد ما يلتقي في كل عقدة (أطراف أسلاك وأطراف عناصر). المربط الذي لا يلتقي فيه غيره غير موصول.
  const attachments = new Array<number>(n).fill(0);
  for (const w of circuit.wires) {
    attachments[nodeOf(w.a)]++;
    attachments[nodeOf(w.b)]++;
  }
  for (const t of terminals.values()) for (const node of t) attachments[node]++;
  const pinNode = (c: CircuitComponent, pin: number) => terminals.get(c.id)![pin];
  const floating = (c: CircuitComponent, pin: number) => attachments[pinNode(c, pin)] <= 1;
  for (const c of timers) {
    const open = [PIN.trig, PIN.thr, PIN.rst].filter((pin) => floating(c, pin));
    if (open.length > 0) {
      warnings.push({
        code: "timer-floating",
        message: `في المؤقت ${c.label}: ${open.map((pin) => TIMER_PINS[pin].name).join(" و ")} ${
          open.length > 1 ? "غير موصولة. اعتبرناها غير مفعّلة، لكن حالتها" : "غير موصول. اعتبرناه غير مفعّل، لكن حالته"
        } في الواقع غير محددة: صِل RST بـ VCC، و TRIG و THR بالمكثفة أو بزر التشغيل.`,
        componentIds: [c.id],
      });
    }
  }

  // ---------- بناء المصفوفة وحلها ----------
  // latch: حالة قلاب كل مؤقت، وهي تحدد المخرج والترانزستور المفرّغ.
  const col = (node: number) => (node === reference ? -1 : node < reference ? node : node - 1);
  const size = (n > 0 ? n - 1 : 0) + sources.length;
  // العقد غير المربوطة بالمرجع في آخر حل (انظر floatingAt).
  let isolated = new Set<number>();
  // حالة كل ثنائي، تتحدد بالتكرار في solveAll.
  const diodes = circuit.components.filter(isDiode);
  const modes: Record<string, DiodeMode> = {};
  for (const c of diodes) modes[c.id] = transient?.state.diodes?.[c.id] ?? "off";
  const solveWith = (latch: Record<string, boolean>): number[] | null => {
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
      if (c.kind === "timer555") {
        for (const pin of [PIN.cv, PIN.out, PIN.gnd]) islands.union(t[PIN.vcc], t[pin]);
        if (!latch[c.id]) islands.union(t[PIN.dis], t[PIN.gnd]);
      }
      if (isDiode(c) && modes[c.id] !== "off") islands.union(t[0], t[1]);
    }
    for (const node of driveNodes) islands.union(node, reference);
    const tied = new Set([islands.find(reference)]);
    isolated = new Set();
    for (let node = 0; node < n; node++) {
      const root = islands.find(node);
      if (root !== islands.find(reference)) isolated.add(node);
      if (tied.has(root)) continue;
      tied.add(root);
      stampConductance(node, reference, 1);
    }
    drives.forEach((d, i) => {
      const g = 1 / d.resistance;
      stampConductance(driveNodes[i], reference, g);
      if (col(driveNodes[i]) >= 0) rhs[col(driveNodes[i])] += g * d.voltage;
    });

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
      if (c.kind === "timer555") {
        const t = terminals.get(c.id)!;
        // المجزئ الداخلي: 5 kΩ بين VCC و CV، ثم 5 + 5 kΩ بين CV و GND.
        stampConductance(t[PIN.vcc], t[PIN.cv], 1 / TIMER_DIVIDER_RESISTANCE);
        stampConductance(t[PIN.cv], t[PIN.gnd], 1 / (2 * TIMER_DIVIDER_RESISTANCE));
        // المخرج يوصل OUT بـ VCC (Q = 1) أو بـ GND (Q = 0).
        stampConductance(t[PIN.out], t[latch[c.id] ? PIN.vcc : PIN.gnd], 1 / TIMER_OUTPUT_RESISTANCE);
        if (!latch[c.id]) stampConductance(t[PIN.dis], t[PIN.gnd], 1 / TIMER_DISCHARGE_RESISTANCE);
        continue;
      }
      if (isDiode(c)) {
        // مار: i(A→K) = g (u − Vf). زينر: i(K→A) = g (−u − Vz). محصور: لا شيء.
        const g = 1 / DIODE_ON_RESISTANCE;
        if (modes[c.id] === "on") {
          const vf = threshold(c);
          stampConductance(a, b, g);
          addRhs(a, g * vf);
          addRhs(b, -g * vf);
        } else if (modes[c.id] === "breakdown") {
          const vz = c.props.zenerVoltage as number;
          stampConductance(a, b, g);
          addRhs(a, -g * vz);
          addRhs(b, g * vz);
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

    return size > 0 ? solveLinear(A, rhs) : [];
  };

  // ---------- قلاب المؤقت: نحل، نقارن، ونعيد الحل إن تغيرت حالته ----------
  // TRIG مفعّل له الأولوية على THR، و RST له الأولوية على الاثنين (جدول وظائف NE555).
  const voltsOf = (x: number[]) => (node: number) => (col(node) < 0 ? 0 : x[col(node)]);
  const internalsOf = (c: CircuitComponent, V: (node: number) => number, previous: boolean): TimerInternals => {
    const u = (pin: number) => V(pinNode(c, pin)) - V(pinNode(c, PIN.gnd));
    const powered = u(PIN.vcc) >= 1;
    const reset = !powered || (!floating(c, PIN.rst) && u(PIN.rst) < TIMER_RESET_VOLTAGE);
    const trigger = powered && !floating(c, PIN.trig) && u(PIN.trig) < u(PIN.cv) / 2;
    const threshold = powered && !floating(c, PIN.thr) && u(PIN.thr) > u(PIN.cv);
    const q = reset ? false : trigger ? true : threshold ? false : previous;
    return {
      trigger,
      threshold,
      reset,
      q,
      discharge: !q,
      voltages: {
        supply: u(PIN.vcc),
        trig: u(PIN.trig),
        thr: u(PIN.thr),
        lowThreshold: u(PIN.cv) / 2,
        highThreshold: u(PIN.cv),
        rst: u(PIN.rst),
      },
      floating: { trig: floating(c, PIN.trig), thr: floating(c, PIN.thr), rst: floating(c, PIN.rst) },
    };
  };
  // ---------- حالات الثنائيات: نحل، نتحقق من كل ثنائي، ونقلب أكثرها تناقضًا ----------
  // مار وتياره سالب ⇒ محصور. محصور وتوتره فوق العتبة ⇒ مار، أو تحت −Vz (زينر) ⇒ منطقة زينر.
  // نقلب ثنائيًا واحدًا في كل مرة: قلب الكل معًا قد يدور بلا نهاية في الدارات ذات الثنائيات المتعددة.
  let diodesSettled = true;
  const solveAll = (latch: Record<string, boolean>): number[] | null => {
    for (let i = 0; i < 4 * diodes.length + 10; i++) {
      const sol = solveWith(latch);
      if (!sol) return null;
      const V = voltsOf(sol);
      let worst: { id: string; mode: DiodeMode; by: number } | null = null;
      for (const c of diodes) {
        const [a, b] = terminals.get(c.id)!;
        const u = V(a) - V(b);
        const vz = c.kind === "zener" ? (c.props.zenerVoltage as number) : Infinity;
        let want: DiodeMode = modes[c.id];
        let by = 0;
        if (modes[c.id] === "on" && u < threshold(c) - DIODE_TOLERANCE) [want, by] = ["off", threshold(c) - u];
        else if (modes[c.id] === "breakdown" && -u < vz - DIODE_TOLERANCE) [want, by] = ["off", vz + u];
        else if (modes[c.id] === "off" && u > threshold(c) + DIODE_TOLERANCE) [want, by] = ["on", u - threshold(c)];
        else if (modes[c.id] === "off" && -u > vz + DIODE_TOLERANCE) [want, by] = ["breakdown", -u - vz];
        if (want !== modes[c.id] && (!worst || by > worst.by)) worst = { id: c.id, mode: want, by };
      }
      if (!worst) {
        diodesSettled = true;
        return sol;
      }
      modes[worst.id] = worst.mode;
    }
    diodesSettled = false;
    return solveWith(latch);
  };

  const latch: Record<string, boolean> = {};
  for (const c of timers) latch[c.id] = transient?.state.latch?.[c.id] ?? false;
  let x = solveAll(latch);
  let settled = timers.length === 0;
  for (let i = 0; x && !settled && i < 8; i++) {
    const V = voltsOf(x);
    const next = Object.fromEntries(timers.map((c) => [c.id, internalsOf(c, V, latch[c.id]).q]));
    if (timers.every((c) => next[c.id] === latch[c.id])) settled = true;
    else {
      Object.assign(latch, next);
      x = solveAll(latch);
    }
  }
  if (x && !diodesSettled) {
    warnings.push({
      code: "diode-unstable",
      message: "تعذر تحديد حالة الثنائيات (مار أو محصور) بشكل متسق. القيم المعروضة تقريبية.",
      componentIds: diodes.map((c) => c.id),
    });
  }
  if (x && !settled) {
    warnings.push({
      code: "timer-unstable",
      message: transient
        ? "المؤقت لا يستقر في هذه اللحظة: مخرجه يغيّر المداخل التي تتحكم فيه فورًا (مثلًا TRIG و THR موصولان بـ DIS دون مكثفة)."
        : "الدارة مهتزة (مُذبذب): لا توجد لها حالة مستقرة. شغّلها مع الزمن لرؤية تغيّرها.",
      componentIds: timers.map((c) => c.id),
    });
  }
  if (!x) {
    errors.push({
      code: "unsolvable",
      message: "تعذر حل الدارة. غالبًا يوجد مولدان موصولان على التفرع مباشرة بجهدين مختلفين.",
      componentIds: sources.map((s) => s.id),
    });
    return { ok: false, errors, warnings };
  }

  const V = voltsOf(x);

  // ---------- النتائج ----------
  const components: Record<string, ComponentResult> = {};
  const state: DcState = { capVoltage: {}, indCurrent: {}, latch: { ...latch }, diodes: { ...modes } };
  for (const c of circuit.components) {
    if (c.kind === "timer555") {
      components[c.id] = timerResult(c, terminals.get(c.id)!, V, latch[c.id]);
      // الحالة المعروضة هي التي حُلّت بها الدارة، حتى لو لم يستقر القلاب.
      components[c.id].timer = { ...internalsOf(c, V, latch[c.id]), q: latch[c.id], discharge: !latch[c.id] };
      const supply = V(pinNode(c, PIN.vcc)) - V(pinNode(c, PIN.gnd));
      if (supply < TIMER_SUPPLY_RANGE[0] || supply > TIMER_SUPPLY_RANGE[1]) {
        warnings.push({
          code: "timer-supply",
          message: `المؤقت ${c.label} يتغذى بـ ${formatSI(supply, "V")} بين VCC و GND، خارج مجال تشغيله (من ${TIMER_SUPPLY_RANGE[0]} V إلى ${TIMER_SUPPLY_RANGE[1]} V).`,
          componentIds: [c.id],
        });
      }
      continue;
    }
    const t = terminals.get(c.id)!;
    const voltage = t.length >= 2 ? V(t[0]) - V(t[1]) : 0;
    let current = 0;
    if (c.kind === "dc_source") current = x[n - 1 + sources.indexOf(c)];
    else if (reactive(c) && c.kind === "capacitor") {
      current = ((c.props.capacitance as number) / transient!.dt) * (voltage - (transient!.state.capVoltage[c.id] ?? 0));
    } else if (reactive(c)) {
      current = (transient!.state.indCurrent[c.id] ?? 0) + (transient!.dt / (c.props.inductance as number)) * voltage;
    } else if (isDiode(c)) {
      if (modes[c.id] === "on") current = (voltage - threshold(c)) / DIODE_ON_RESISTANCE;
      if (modes[c.id] === "breakdown") current = -(-voltage - (c.props.zenerVoltage as number)) / DIODE_ON_RESISTANCE;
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
    if (isDiode(c)) {
      // ثنائي «مار» في فرع معزول لا يمر فيه تيار: نعرضه محصورًا، فالحالتان متكافئتان هنا.
      result.diode = { mode: current === 0 ? "off" : modes[c.id] };
      if (c.kind === "led") {
        const rated = c.props.ratedCurrent as number;
        result.brightness = Math.max(0, current / rated);
        if (current > rated * 1.1) {
          warnings.push({
            code: "led-overload",
            message: `الثنائي الضوئي ${c.label} يمر فيه ${formatSI(current, "A")}، أكثر من شدته الاسمية ${formatSI(rated, "A")}. في الواقع يحترق: أضف مقاومة حماية على التسلسل، R = (E − Vf) / I.`,
            componentIds: [c.id],
          });
        }
      } else if (Math.abs(current) > (c.kind === "diode" ? (c.props.maxCurrent as number) : Infinity)) {
        warnings.push({
          code: "diode-overload",
          message: `الثنائي ${c.label} يمر فيه ${formatSI(Math.abs(current), "A")}، أكثر مما يتحمله (${formatSI(c.props.maxCurrent as number, "A")}). في الواقع يحترق: أضف مقاومة تحدّ الشدة.`,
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
    floatingAt: (p) => !index.has(pointKey(p)) || isolated.has(index.get(pointKey(p))!),
    drives: drives.map((d, i) => clean((d.voltage - V(driveNodes[i])) / d.resistance)),
  };
}

const latchChanged = (before: DcState, after: DcState) =>
  Object.entries(after.latch ?? {}).some(([id, q]) => (before.latch?.[id] ?? false) !== q);

// خطوة زمنية بطول dt تحدد لحظة انقلاب قلاب المؤقت بدقة. الخطوة التي ينقلب فيها القلاب تُحل كلها
// بحالته الجديدة، فلو انقلب في منتصف خطوة طويلة لبدأت المكثفة تفرغ من أولها. لذلك نبحث بالتنصيف
// عن آخر لحظة قبل الانقلاب (lo)، نتقدم إليها، ثم نكمل: الخطوة التالية تنقلب فورًا بخطوة صغيرة جدًا.
// maxEvents يحمي من دارة تنقلب بلا توقف.
export function stepTransient(
  circuit: Circuit,
  state: DcState,
  dt: number,
  bridge?: Bridge,
  maxEvents = 32,
): SimulationResult {
  const full = simulate(circuit, { state, dt }, bridge);
  if (!full.ok || maxEvents <= 0 || !latchChanged(state, full.state)) return full;
  let lo = 0;
  let hi = dt;
  while (hi - lo > dt * 1e-6) {
    const mid = (lo + hi) / 2;
    const r = simulate(circuit, { state, dt: mid }, bridge);
    if (r.ok && latchChanged(state, r.state)) hi = mid;
    else lo = mid;
  }
  // lo = 0: الانقلاب فوري، فنعبره بالخطوة الصغيرة hi.
  const until = lo > 0 ? lo : hi;
  const first = simulate(circuit, { state, dt: until }, bridge);
  if (!first.ok || dt - until <= dt * 1e-6) return first;
  return stepTransient(circuit, first.state, dt - until, bridge, maxEvents - 1);
}
