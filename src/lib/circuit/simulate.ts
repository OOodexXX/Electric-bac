import { getDef } from "./catalog";
import { pointKey, terminalPoints, type Circuit, type CircuitComponent, type Point } from "./model";
import type { LogicValue } from "./logic";
import { invalidPropsIssue } from "./props";
import {
  CONTROL_PIN,
  SWITCHING,
  type DiodeMode,
  type MosfetInternals,
  type RelayInternals,
  type Stamp,
  type SwitchingMode,
  type ThyristorInternals,
  type TransistorInternals,
} from "./switching";
import { formatSI } from "./units";

export type { DiodeMode } from "./switching";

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
// مولد نبضات القدح: نبضة 5 V بمقاومة داخلية 100 Ω (مع زناد 100 Ω: IG = 25 mA).
export const GATE_PULSE_VOLTAGE = 5; // V
export const GATE_DRIVER_RESISTANCE = 100; // Ω
// مجال التغذية في وثيقة الصانع.
const TIMER_SUPPLY_RANGE = [4.5, 16] as const; // V
const ZERO_CURRENT = 1e-9; // A: أقل من 1 nA يُعتبر صفرًا (بقايا التقريب الحسابي).
// أكبر عدد من المجاهيل (جهود العقد وتيارات المولدات) يحله المحرك. الحل بمصفوفة كاملة: ذاكرتها تكبر مع
// مربع هذا العدد، وكل عنصر غير خطي يضيف حلولًا. دارة أكبر (ملف مستورد متعمد مثلًا) كانت ستجمّد الصفحة
// أو تستهلك ذاكرتها. أكبر قالب فيه نحو 60 مجهولًا.
export const MAX_UNKNOWNS = 600;

export type IssueCode =
  | "unsupported"
  | "invalid-prop"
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
  | "diode-unstable"
  | "transistor-overload"
  | "relay-overload"
  | "control-floating"
  | "transformer-dc"
  | "too-large";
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
  // للعناصر غير الخطية (switching.ts): الحالة التي حُلّت بها الدارة وما يلزم لعرضها.
  diode?: { mode: DiodeMode };
  transistor?: TransistorInternals;
  mosfet?: MosfetInternals;
  relay?: RelayInternals;
  thyristor?: ThyristorInternals;
  // للفولطمتر والأمبيرمتر في المتناوب: شعاع فرينل للمقدار المقاس على آخر دور كامل.
  phasor?: Phasor;
  // لراسم الاهتزاز: توتر كل قناة بالنسبة لمربط الأرضي ⏚ (null إذا كانت القناة غير موصولة).
  scope?: { y1: number | null; y2: number | null };
  // للمحول: التوتران والشدتان (القيم المنتجة في المتناوب) والاستطاعتان الفعالتان. i2 الخارجة من S1.
  transformer?: { u1: number; i1: number; u2: number; i2: number; p1: number; p2: number; ratio: number };
  // للواطمتر في المتناوب: الاستطاعة الفعالة P (متوسط u × i)، والظاهرية S = U × I، ومعامل الاستطاعة.
  // phi: زاوية تأخر i عن u (بالدرجات، موجبة في الحمولة الحثية)، و q = U × I × sin φ (موجبة في الحثية)،
  // من أشعة التوافقية الأساسية. غائبتان قبل دور كامل.
  wattmeter?: { p: number; s: number; cosPhi: number; u: number; i: number; phi?: number; q?: number };
};

// تيار وتوتر فرعي المحول (التسرب في الثانوي، والتمغنط في الأولي) في آخر خطوة، لطريقة شبه المنحرف.
export type TransformerState = { is: number; vs: number; im: number; vm: number };

// تراكم قيمة جهاز قياس خلال الدور الجاري، وآخر قيمتين على دور كامل.
// last: القيمة في نهاية الخطوة السابقة، للتكامل بطريقة شبه المنحرف (الإشارة المقطوعة بالثايرستور تقفز
// من 0 إلى قيمتها العظمى: قيمة نهاية الخطوة وحدها تُضيع نصف خطوة من الطاقة عند كل قفزة).
// re و im: تكامل x × sin(ωt) و x × cos(ωt) على الدور الجاري (تحويل فورييه للتوافقية الأساسية)،
// ومنهما phasor على آخر دور كامل.
export type MeterAccumulator = {
  elapsed: number;
  sum: number;
  sumSq: number;
  last?: number;
  average?: number;
  rms?: number;
  re?: number;
  im?: number;
  phasor?: Phasor;
};

// شعاع فرينل للتوافقية الأساسية: x(t) ≈ rms × √2 × sin(ωt + phase). الطور بالدرجات، ومرجعه أصل الزمن،
// أي طور المولد المتناوب الأول (التوتر البسيط v1 للمنبع ثلاثي الأطوار).
export type Phasor = { rms: number; phase: number };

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
  // حالة كل عنصر غير خطي (ثنائي، ترانزستور، مرحل). للمرحل هي ذاكرة حقيقية (تخلّف بين الإغلاق والفتح)،
  // وللباقي تخمين أول للخطوة التالية فقط.
  modes?: Record<string, SwitchingMode>;
  // الزمن المحاكى عند هذه الحالة (للمولد المتناوب)، وتراكم أجهزة القياس على الدور الجاري.
  time?: number;
  meters?: Record<string, MeterAccumulator>;
  transformers?: Record<string, TransformerState>;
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

// مولد متناوب: أحادي الطور أو ثلاثي الأطوار (تواتره يحدد الدور لأجهزة القياس ونبضات القدح).
const isAc = (c: CircuitComponent) => c.kind === "ac_source" || c.kind === "three_phase_source";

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
  // قيمة خارج حدودها (مقاومة 0 Ω، تواتر سالب...) لا تصل إلى الحساب.
  const invalid = invalidPropsIssue(circuit);
  if (invalid) return { ok: false, errors: [invalid], warnings };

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
  // المحول: عقدة داخلية X بين الثانوي المثالي وفرع التسرب (Rs، Xs) الواصل إلى S1.
  const transformers = circuit.components.filter((c) => c.kind === "transformer");
  const xfNode = new Map<string, number>();
  for (const c of transformers) {
    index.set(`internal:${c.id}`, index.size);
    xfNode.set(c.id, index.size - 1);
  }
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

  // المولدات: المستمر بتوتر ثابت، والمتناوب بـ u(t) = U √2 sin(2π f t) في نهاية الخطوة. المنبع ثلاثي
  // الطور ثلاثة مولدات متناوبة بين L1 و L2 و L3 والحيادي N، متأخرة بـ 0° و 120° و 240° (الترتيب المباشر).
  // كل «فرع» منبع توتر في المعادلات: له تياره المجهول.
  const sources = circuit.components.filter((c) => c.kind === "dc_source" || isAc(c));
  const time = transient ? (transient.state.time ?? 0) + transient.dt : 0;
  const sine = (s: CircuitComponent, lagDeg: number) =>
    (s.props.voltage as number) * Math.SQRT2 * Math.sin(2 * Math.PI * (s.props.frequency as number) * time - (lagDeg * Math.PI) / 180);
  type Branch = { comp: CircuitComponent; plus: number; minus: number; voltage: () => number };
  const branches: Branch[] = sources.flatMap((s): Branch[] => {
    const t = terminals.get(s.id)!;
    if (s.kind === "three_phase_source") {
      return [0, 1, 2].map((k) => ({ comp: s, plus: t[k], minus: t[3], voltage: () => sine(s, 120 * k) }));
    }
    return [{ comp: s, plus: t[0], minus: t[1], voltage: () => (s.kind === "ac_source" ? sine(s, 0) : (s.props.voltage as number)) }];
  });
  // المجاهيل: جهود العقد (عدا المرجع)، ثم تيار كل مولد، ثم تيار الثانوي المثالي لكل محول.
  const size = (n > 0 ? n - 1 : 0) + branches.length + transformers.length;
  if (size > MAX_UNKNOWNS) {
    errors.push({
      code: "too-large",
      message: `الدارة أكبر مما يستطيع المختبر حسابه: في معادلاتها ${size} مجهولًا (جهد كل نقطة توصيل وتيار كل مولد)، والحد ${MAX_UNKNOWNS}. احذف ما لا تحتاجه، أو قسّمها إلى دارات أصغر.`,
      componentIds: [],
    });
    return { ok: false, errors, warnings };
  }
  // مولد نبضات القدح: منبع 5 V عبر 100 Ω بين G و K، فعّال من الزاوية α (طور المولد المتناوب الأول،
  // الذي يبدأ بـ 0 عند t = 0) لعرض width، و α + 180° أيضًا إن اخترنا النوبتين. بدون مولد متناوب لا نبضات.
  const acPhaseSource = sources.find((s) => isAc(s) && (s.props.frequency as number) > 0);
  // الطور عند نهاية الخطوة. stepTransient يحدد بالتنصيف لحظة القدح بدقة (انظر stateChanged).
  const pulseActive = (c: CircuitComponent) => {
    if (!transient || !acPhaseSource) return false;
    const theta = (((360 * (acPhaseSource.props.frequency as number) * time) % 360) + 360) % 360;
    const alpha = c.props.alpha as number;
    const width = c.props.width as number;
    const inside = (start: number) => ((theta - start) % 360 + 360) % 360 < width;
    return inside(alpha) || (c.props.both === true && inside(alpha + 180));
  };
  for (const { comp: s, plus, minus } of branches) {
    if (conductive.find(plus) === conductive.find(minus) && !errors.some((e) => e.componentIds.includes(s.id))) {
      errors.push({
        code: "short",
        message: `دارة قصيرة! قطبا المولد ${s.label} موصولان مباشرة بأسلاك أو بقاطعة مغلقة أو بأمبيرمتر، دون أي مستقبل بينهما. نظريًا تصبح الشدة لانهائية، وفي الواقع يتلف المولد أو يحترق السلك.`,
        componentIds: [s.id],
      });
    }
  }
  if (errors.length > 0) return { ok: false, errors, warnings };

  for (const c of circuit.components) {
    if (c.kind === "ground" || c.kind === "dc_source" || isAc(c) || c.kind === "switch" || c.kind === "push_button") continue;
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
  else if (branches.length > 0) reference = branches[0].minus;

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
  for (const c of circuit.components) {
    const pin = CONTROL_PIN[c.kind];
    if (pin && floating(c, 0)) {
      warnings.push({
        code: "control-floating",
        message: `${c.label}: مدخل التحكم ${pin} غير موصول، فحالته في الواقع غير محددة. اعتبرناه 0 V (محصور).`,
        componentIds: [c.id],
      });
    }
  }

  // ---------- بناء المصفوفة وحلها ----------
  // latch: حالة قلاب كل مؤقت، وهي تحدد المخرج والترانزستور المفرّغ.
  const col = (node: number) => (node === reference ? -1 : node < reference ? node : node - 1);
  const xfColumn = (c: CircuitComponent) => n - 1 + branches.length + transformers.indexOf(c);

  // نموذج كاب للمحول: ثانوي مثالي u = m × u1، يليه Rs و Xs على التسلسل، وفي الأولي Rf ∥ Xm (الضياعات
  // الحديدية والتمغنط). المحاثتان Ls = Xs / ω و Lm = Xm / ω بطريقة شبه المنحرف (أويلر العكسية تضيف
  // ضياعًا وهميًا في Lm الكبيرة). بدون transient: لا نقل في المستمر (m = 0)، و Lm دارة مفتوحة.
  const omega = 2 * Math.PI * ((sources.find(isAc)?.props.frequency as number) || 50);
  const xfBranches = (c: CircuitComponent) => {
    const rs = c.props.rs as number;
    const ls = (c.props.xs as number) / omega;
    const lm = (c.props.xm as number) > 0 ? (c.props.xm as number) / omega : 0;
    const prev = transient?.state.transformers?.[c.id];
    if (!transient) return { gs: 1 / Math.max(rs, CONDUCTOR_RESISTANCE), is: 0, gm: 0, im: 0, ratio: 0 };
    const a = (2 * ls) / transient.dt;
    const gs = 1 / Math.max(a + rs, CONDUCTOR_RESISTANCE);
    const gm = lm > 0 ? transient.dt / (2 * lm) : 0;
    return {
      gs,
      is: gs * ((prev?.vs ?? 0) + (prev?.is ?? 0) * (a - rs)),
      gm,
      im: lm > 0 ? (prev?.im ?? 0) + gm * (prev?.vm ?? 0) : 0,
      ratio: c.props.ratio as number,
    };
  };
  // العقد غير المربوطة بالمرجع في آخر حل (انظر floatingAt).
  let isolated = new Set<number>();
  // حالة كل عنصر غير خطي (switching.ts)، تتحدد بالتكرار في solveAll.
  const switching = circuit.components.filter((c) => SWITCHING[c.kind]);
  const handler = (c: CircuitComponent) => SWITCHING[c.kind]!;
  const modes: Record<string, SwitchingMode> = {};
  for (const c of switching) modes[c.id] = transient?.state.modes?.[c.id] ?? handler(c).initial;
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
      if (rOf(c) !== null || c.kind === "dc_source" || c.kind === "ac_source" || reactive(c)) islands.union(t[0], t[1]);
      if (c.kind === "three_phase_source") for (const k of [0, 1, 2]) islands.union(t[k], t[3]);
      if (c.kind === "ground") islands.union(t[0], reference);
      if (c.kind === "gate_driver") islands.union(t[0], t[1]);
      if (c.kind === "timer555") {
        for (const pin of [PIN.cv, PIN.out, PIN.gnd]) islands.union(t[PIN.vcc], t[pin]);
        if (!latch[c.id]) islands.union(t[PIN.dis], t[PIN.gnd]);
      }
      if (SWITCHING[c.kind]) for (const [p, q] of handler(c).joins(t, modes[c.id])) islands.union(p, q);
      if (c.kind === "transformer") {
        // الأولي والثانوي معزولان كهربائيًا: جزءان منفصلان.
        if ((c.props.rf as number) > 0 || (transient && (c.props.xm as number) > 0)) islands.union(t[0], t[1]);
        islands.union(xfNode.get(c.id)!, t[2]);
        islands.union(xfNode.get(c.id)!, t[3]);
      }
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
    const addA = (row: number, node: number, value: number) => {
      if (col(row) >= 0 && col(node) >= 0) A[col(row)][col(node)] += value;
    };
    const stamp: Stamp = {
      g: stampConductance,
      i: addRhs,
      vccs: (from, to, cp, cn, gm) => {
        addA(from, cp, gm);
        addA(from, cn, -gm);
        addA(to, cp, -gm);
        addA(to, cn, gm);
      },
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
      if (SWITCHING[c.kind]) {
        handler(c).stamp(c, terminals.get(c.id)!, modes[c.id], stamp);
        continue;
      }
      if (c.kind === "gate_driver") {
        const g = 1 / GATE_DRIVER_RESISTANCE;
        stampConductance(a, b, g);
        if (pulseActive(c)) {
          addRhs(a, g * GATE_PULSE_VOLTAGE);
          addRhs(b, -g * GATE_PULSE_VOLTAGE);
        }
        continue;
      }
      if (c.kind === "transformer") {
        const [p1, p2, s1, s2] = terminals.get(c.id)!;
        const xn = xfNode.get(c.id)!;
        const k = xfColumn(c);
        const br = xfBranches(c);
        // الثانوي المثالي: V(X) − V(S2) = m (V(P1) − V(P2))، وتياره j يدخله من X.
        // الأولي يمتص i1 = −m × j (توازن الاستطاعة في المحول المثالي).
        const put = (row: number, colIndex: number, v: number) => {
          if (row >= 0 && colIndex >= 0) A[row][colIndex] += v;
        };
        put(col(xn), k, 1);
        put(col(s2), k, -1);
        put(k, col(xn), 1);
        put(k, col(s2), -1);
        put(k, col(p1), -br.ratio);
        put(k, col(p2), br.ratio);
        put(col(p1), k, -br.ratio);
        put(col(p2), k, br.ratio);
        // فرع التسرب من X إلى S1: i = gs × u + is.
        stampConductance(xn, s1, br.gs);
        addRhs(xn, -br.is);
        addRhs(s1, br.is);
        // فرع التمغنط والضياعات الحديدية بين P1 و P2.
        if ((c.props.rf as number) > 0) stampConductance(p1, p2, 1 / (c.props.rf as number));
        if (br.gm > 0) {
          stampConductance(p1, p2, br.gm);
          addRhs(p1, -br.im);
          addRhs(p2, br.im);
        }
        continue;
      }
      const r = rOf(c);
      if (r === null) continue;
      stampConductance(a, b, 1 / r);
    }
    branches.forEach(({ plus, minus, voltage }, j) => {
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
      rhs[k] = voltage();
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
  // ---------- حالات العناصر غير الخطية: نحل، يتحقق كل عنصر من حالته، ونقلب أكثرها تناقضًا ----------
  // نقلب عنصرًا واحدًا في كل مرة: قلب الكل معًا قد يدور بلا نهاية في الدارات ذات العناصر المتعددة.
  let switchingSettled = true;
  const solveAll = (latch: Record<string, boolean>): number[] | null => {
    for (let i = 0; i < 4 * switching.length + 10; i++) {
      const sol = solveWith(latch);
      if (!sol) return null;
      const V = voltsOf(sol);
      let worst: { id: string; mode: SwitchingMode; by: number } | null = null;
      for (const c of switching) {
        const want = handler(c).next(c, terminals.get(c.id)!, modes[c.id], V);
        if (want && (!worst || want.by > worst.by)) worst = { id: c.id, ...want };
      }
      if (!worst) {
        switchingSettled = true;
        return sol;
      }
      modes[worst.id] = worst.mode;
    }
    switchingSettled = false;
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
  if (x && !switchingSettled) {
    warnings.push({
      code: "diode-unstable",
      message: "تعذر تحديد حالة الثنائيات أو الترانزستورات (مار أو محصور) بشكل متسق. القيم المعروضة تقريبية.",
      componentIds: switching.map((c) => c.id),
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
  const state: DcState = { capVoltage: {}, indCurrent: {}, latch: { ...latch }, modes: { ...modes }, time, meters: {}, transformers: {} };
  if (transformers.length > 0 && !sources.some(isAc)) {
    warnings.push({
      code: "transformer-dc",
      message: "المحول يعمل بالتيار المتناوب فقط: التدفق المغناطيسي الثابت لا يولد توترًا في الثانوي. غذِّه بمولد متناوب.",
      componentIds: transformers.map((c) => c.id),
    });
  }

  // في دارة فيها مولد متناوب: أجهزة القياس تعرض القيمة المتوسطة (DC) أو المنتجة (AC) على آخر دور كامل،
  // والمصباح يضيء حسب استطاعته المتوسطة (للمصباح عطالة حرارية: لا يومض مع الإشارة).
  const acSource = sources.find((s) => isAc(s) && (s.props.frequency as number) > 0);
  const period = acSource && transient ? 1 / (acSource.props.frequency as number) : null;
  const accumulate = (key: string, value: number) => {
    if (!period) return null;
    const dt = transient!.dt;
    const a = { ...(transient!.state.meters?.[key] ?? { elapsed: 0, sum: 0, sumSq: 0 }) };
    a.elapsed += dt;
    const prev = a.last ?? value;
    a.sum += ((value + prev) / 2) * dt;
    a.sumSq += ((value * value + prev * prev) / 2) * dt;
    // x(t) = X √2 sin(ωt + φ): (2/T) ∫ x sin(ωt) = X √2 cos φ، و (2/T) ∫ x cos(ωt) = X √2 sin φ.
    const w = (2 * Math.PI) / period;
    a.re = (a.re ?? 0) + ((value * Math.sin(w * time) + prev * Math.sin(w * (time - dt))) / 2) * dt;
    a.im = (a.im ?? 0) + ((value * Math.cos(w * time) + prev * Math.cos(w * (time - dt))) / 2) * dt;
    a.last = value;
    const running = { average: a.sum / a.elapsed, rms: Math.sqrt(a.sumSq / a.elapsed) };
    if (a.elapsed >= period - dt / 2) {
      a.average = running.average;
      a.rms = running.rms;
      const [re, im] = [(2 * a.re) / a.elapsed, (2 * a.im) / a.elapsed];
      a.phasor = { rms: Math.hypot(re, im) / Math.SQRT2, phase: (Math.atan2(im, re) * 180) / Math.PI };
      a.elapsed = 0;
      a.sum = 0;
      a.sumSq = 0;
      a.re = 0;
      a.im = 0;
    }
    state.meters![key] = a;
    // قبل اكتمال أول دور نعرض القيمة على الجزء المنقضي منه (والشعاع لا يُعرف قبل دور كامل).
    return a.average !== undefined
      ? { average: a.average, rms: a.rms!, phasor: a.phasor, complete: true }
      : { ...running, phasor: undefined, complete: false };
  };
  const meterReading = (c: CircuitComponent, value: number, unit: string): { reading: Reading; phasor?: Phasor } => {
    const m = accumulate(c.id, value);
    if (!m) return { reading: { value, unit, text: formatSI(value, unit) } };
    const shown = c.props.ac === true ? m.rms : m.average;
    return { reading: { value: shown, unit, text: `${c.props.ac === true ? "AC" : "DC"} ${formatSI(shown, unit)}` }, phasor: m.phasor };
  };

  for (const c of circuit.components) {
    if (c.kind === "three_phase_source") {
      // تيار كل خط (الخارج من L1 و L2 و L3)، والاستطاعة التي يقدمها المنبع.
      const t = terminals.get(c.id)!;
      const first = branches.findIndex((b) => b.comp === c);
      const lines = [0, 1, 2].map((k) => -x[n - 1 + first + k]);
      const power = [0, 1, 2].reduce((p, k) => p + (V(t[k]) - V(t[3])) * lines[k], 0);
      components[c.id] = { current: clean(lines[0]), voltage: cleanVoltage(V(t[0]) - V(t[3])), power: -power };
      continue;
    }
    if (c.kind === "gate_driver") {
      const [g, k] = terminals.get(c.id)!;
      const u = V(g) - V(k);
      const pulse = pulseActive(c);
      // التيار الخارج من الطرف G نحو الزناد.
      const current = clean(((pulse ? GATE_PULSE_VOLTAGE : 0) - u) / GATE_DRIVER_RESISTANCE);
      components[c.id] = {
        current,
        voltage: cleanVoltage(u),
        power: -u * current,
        reading: { value: pulse ? 1 : 0, unit: "", text: `α = ${c.props.alpha}°${pulse ? " ⚡" : ""}` },
      };
      continue;
    }
    if (c.kind === "oscilloscope") {
      const t = terminals.get(c.id)!;
      const channel = (pin: number) => (floating(c, pin) ? null : cleanVoltage(V(t[pin]) - V(t[2])));
      components[c.id] = { current: 0, voltage: 0, power: 0, scope: { y1: channel(0), y2: channel(1) } };
      continue;
    }
    if (SWITCHING[c.kind]) {
      const r = handler(c).result(c, terminals.get(c.id)!, modes[c.id], V);
      components[c.id] = r.result;
      warnings.push(...r.warnings);
      continue;
    }
    if (c.kind === "transformer") {
      const [p1, p2, s1, s2] = terminals.get(c.id)!;
      const xn = xfNode.get(c.id)!;
      const br = xfBranches(c);
      const u1 = V(p1) - V(p2);
      const u2 = V(s1) - V(s2);
      const vs = V(xn) - V(s1);
      // i2: الخارجة من S1 نحو الحمولة. i1: الداخلة من P1 (المنقولة + الضياعات الحديدية + التمغنط).
      const i2 = br.gs * vs + br.is;
      const im = br.gm * u1 + br.im;
      const rf = c.props.rf as number;
      const i1 = -br.ratio * x[xfColumn(c)] + (rf > 0 ? u1 / rf : 0) + im;
      const acc = (key: string, v: number) => accumulate(`${c.id}:${key}`, v);
      // تيار التمغنط عند التشغيل فيه مركبة مستمرة (تيار الإقلاع) لا تخمد في النموذج المثالي.
      // في المحول الحقيقي تخمد خلال أدوار قليلة: نطرح متوسطها عند نهاية كل دور كامل.
      let imNext = im;
      if (acc("im", im)?.complete && state.meters![`${c.id}:im`].elapsed === 0) imNext = im - state.meters![`${c.id}:im`].average!;
      if (transient) state.transformers![c.id] = { is: i2, vs, im: imNext, vm: u1 };
      const a = { u1: acc("u1", u1), i1: acc("i1", i1), u2: acc("u2", u2), i2: acc("i2", i2), p1: acc("p1", u1 * i1), p2: acc("p2", u2 * i2) };
      const shown = a.u1
        ? { u1: a.u1.rms, i1: a.i1!.rms, u2: a.u2!.rms, i2: a.i2!.rms, p1: a.p1!.average, p2: a.p2!.average }
        : { u1, i1, u2, i2, p1: u1 * i1, p2: u2 * i2 };
      components[c.id] = {
        current: clean(i1),
        voltage: cleanVoltage(u1),
        power: u1 * i1 - u2 * i2,
        transformer: {
          u1: cleanVoltage(shown.u1),
          i1: clean(shown.i1),
          u2: cleanVoltage(shown.u2),
          i2: clean(shown.i2),
          p1: shown.p1,
          p2: shown.p2,
          ratio: c.props.ratio as number,
        },
        reading: { value: shown.u2, unit: "V", text: `U2 = ${formatSI(cleanVoltage(shown.u2), "V")}` },
      };
      continue;
    }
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
    if (c.kind === "dc_source" || c.kind === "ac_source") current = x[n - 1 + branches.findIndex((b) => b.comp === c)];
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
      const power = accumulate(`${c.id}:p`, result.power)?.average ?? result.power;
      result.brightness = Math.max(0, power / rated);
      if (power > rated * 1.1) {
        warnings.push({
          code: "lamp-overload",
          message: `المصباح ${c.label} يستقبل ${formatSI(power, "W")}، أكثر من استطاعته الاسمية ${formatSI(rated, "W")}. في الواقع قد يحترق.`,
          componentIds: [c.id],
        });
      }
    }
    if (c.kind === "ammeter" || c.kind === "voltmeter") {
      const m = meterReading(c, c.kind === "ammeter" ? current : shownVoltage, c.kind === "ammeter" ? "A" : "V");
      result.reading = m.reading;
      if (m.phasor) result.phasor = m.phasor;
    }
    if (c.kind === "capacitor") result.reading = { value: shownVoltage, unit: "V", text: `u = ${formatSI(shownVoltage, "V")}` };
    if (c.kind === "inductor") result.reading = { value: current, unit: "A", text: `i = ${formatSI(current, "A")}` };
    if (c.kind === "wattmeter") {
      // الوشيعة الفولطمترية (U1 − U2) بمقاومة لانهائية: p = u × i.
      const u = cleanVoltage(V(t[2]) - V(t[3]));
      result.voltage = u;
      result.power = u * current;
      result.reading = { value: result.power, unit: "W", text: formatSI(result.power, "W") };
      // في المتناوب: P متوسط u × i على دور، S = U × I بالقيم المنتجة، cos φ = P / S.
      const p = accumulate(`${c.id}:p`, result.power);
      const ur = accumulate(`${c.id}:u`, u);
      const ir = accumulate(`${c.id}:i`, current);
      if (p && ur && ir) {
        const s = ur.rms * ir.rms;
        result.wattmeter = { p: p.average, s, cosPhi: s > 0 ? Math.min(1, Math.abs(p.average) / s) : 1, u: ur.rms, i: ir.rms };
        if (ur.phasor && ir.phasor) {
          const phi = ((((ur.phasor.phase - ir.phasor.phase + 180) % 360) + 360) % 360) - 180;
          result.wattmeter.phi = phi;
          result.wattmeter.q = ur.phasor.rms * ir.phasor.rms * Math.sin((phi * Math.PI) / 180);
        }
        result.reading = { value: p.average, unit: "W", text: `P = ${formatSI(p.average, "W")}` };
      }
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

// تغيّر حالة: قلاب مؤقت، أو حالة عنصر غير خطي (ثنائي، ترانزستور، ثايرستور...) كانت معروفة قبل الخطوة.
// (الحالة الغائبة قبل الخطوة الأولى ليست حدثًا: هي تخمين أول فقط.)
const stateChanged = (before: DcState, after: DcState) =>
  Object.entries(after.latch ?? {}).some(([id, q]) => (before.latch?.[id] ?? false) !== q) ||
  Object.entries(after.modes ?? {}).some(([id, m]) => before.modes?.[id] !== undefined && before.modes[id] !== m);

// خطوة زمنية بطول dt تحدد لحظة تغيّر الحالة بدقة (انقلاب قلاب المؤقت، قدح ثايرستور، إطفاؤه عند صفر
// التيار، مرور ثنائي...). الخطوة التي تتغير فيها الحالة تُحل كلها بالحالة الجديدة، فلو تغيرت في منتصف
// خطوة طويلة لبدأ أثرها من أولها. لذلك نبحث بالتنصيف عن آخر لحظة قبل التغيّر (lo)، نتقدم إليها، ثم
// نكمل: الخطوة التالية تتغير فورًا بخطوة صغيرة جدًا. maxEvents يحمي من دارة تتغير بلا توقف.
export function stepTransient(
  circuit: Circuit,
  state: DcState,
  dt: number,
  bridge?: Bridge,
  maxEvents = 32,
  // يُستدعى لكل خطوة جزئية مقبولة (مثلًا لراسم الاهتزاز: يرى القفزة عند لحظة القدح بدقة).
  observe?: (r: SimulationOk) => void,
): SimulationResult {
  const full = simulate(circuit, { state, dt }, bridge);
  if (!full.ok || maxEvents <= 0 || !stateChanged(state, full.state)) {
    if (full.ok) observe?.(full);
    return full;
  }
  let lo = 0;
  let hi = dt;
  while (hi - lo > dt * 1e-6) {
    const mid = (lo + hi) / 2;
    const r = simulate(circuit, { state, dt: mid }, bridge);
    if (r.ok && stateChanged(state, r.state)) hi = mid;
    else lo = mid;
  }
  // lo = 0: الانقلاب فوري، فنعبره بالخطوة الصغيرة hi.
  const until = lo > 0 ? lo : hi;
  const first = simulate(circuit, { state, dt: until }, bridge);
  if (first.ok) observe?.(first);
  if (!first.ok || dt - until <= dt * 1e-6) return first;
  return stepTransient(circuit, first.state, dt - until, bridge, maxEvents - 1, observe);
}
