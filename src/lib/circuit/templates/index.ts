import type { Circuit } from "../model";
import { buildCircuit, type Builder } from "./build";

// مكتبة قوالب المختبر (قرار 2026-10-23 في docs/decisions.md).
// كل قالب: دارة جاهزة + شرح قصير + تجارب مقترحة + الدروس المرتبطة (slug الدرس في المنهج).
// الشرح مسودة كتبها المساعد وتحتاج مراجعة أستاذ (status: "draft").
// لاحقًا تنتقل القوالب إلى Firestore وتُدار من لوحة الإدارة؛ الدارة تُحفظ عندها بصيغة JSON.
//
// تذكير بمواضع الأطراف (بوحدات الشبكة، للعنصر في (x,y)):
//   مدخل منطقي / ساعة: المخرج (x+2,y) — مبيّن: المدخل (x-2,y)
//   بوابة بمدخلين: (x-3,y-1) (x-3,y+1) → (x+3,y)
//   قلاب D/T/RS: مدخلان (x-3,y∓1) → Q (x+3,y-1)، Q̄ (x+3,y+1)
//   عداد / سجل: مدخلان (x-3,y∓1) → Q0..Q3 (x+3, y-3/-1/+1/+3)
//   عنصر بطرفين: (x-2,y) و (x+2,y) — مولد: + يسارًا و − يمينًا
//   NE555: TRIG (x-4,y-2) THR (x-4,y) DIS (x-4,y+2) — OUT (x+4,y-2) RST (x+4,y) CV (x+4,y+2) — VCC (x,y-4) GND (x,y+4)

export type TemplateCategory = "sequential-logic" | "timers" | "electronics" | "ac" | "three-phase" | "electricity-basics";

export const TEMPLATE_CATEGORIES: { id: TemplateCategory; label: string }[] = [
  { id: "sequential-logic", label: "المنطق التعاقبي" },
  { id: "timers", label: "المؤجلات و NE555" },
  { id: "electronics", label: "الثنائيات والترانزستورات" },
  { id: "ac", label: "التيار المتناوب والتقويم" },
  { id: "three-phase", label: "التيار ثلاثي الأطوار" },
  { id: "electricity-basics", label: "أساسيات الكهرباء" },
];

// ثنائيات قوالب التقويم مثالية (عتبة 0 V)، كما في قوانين الدرس (قرار المالك). كذلك الثايرستور والترياك:
// VT = 0 V، وتيار إمساك صغير جدًا حتى يُطفأ عند مرور التيار بالصفر.
const IDEAL_DIODE = { threshold: 0 };
const IDEAL_THYRISTOR = { threshold: 0, ih: 1e-6 };

// شبكة ثلاثية الأطوار 230 V / 400 V، 50 Hz. المنبع في (2, 6): L1 (5,3)، L2 (5,5)، L3 (5,7)، N (5,9).
function threePhaseSource(b: Builder) {
  b.add("three_phase_source", 2, 6, { label: "G", props: { voltage: 230, frequency: 50 } });
}
// أمبيرمترات الخطوط A1 و A2 و A3 (وضع AC) بين x = 7 و x = 11 على كل خط.
function lineAmmeters(b: Builder) {
  for (const [k, y] of [[1, 3], [2, 5], [3, 7]]) {
    b.add("ammeter", 9, y, { label: `A${k}`, props: { ac: true } });
    b.wire([5, y], [7, y]);
  }
}
// حمولة نجمية: R1 و R2 و R3 عمودية في (20/26/32, 15)، نقطتها المشتركة الخط y = 17، والحيادي عبر
// الأمبيرمتر AN (والقاطعة KN إن طُلبت). VR1 يقيس توتر العنصر الأول.
function starLoad(b: Builder, [r1, r2, r3]: number[], neutralSwitch: boolean) {
  const ac = { ac: true };
  threePhaseSource(b);
  lineAmmeters(b);
  b.add("resistor", 20, 15, { vertical: true, label: "R1", props: { resistance: r1 } });
  b.add("resistor", 26, 15, { vertical: true, label: "R2", props: { resistance: r2 } });
  b.add("resistor", 32, 15, { vertical: true, label: "R3", props: { resistance: r3 } });
  b.add("voltmeter", 17, 15, { vertical: true, label: "VR1", props: ac });
  // معكوس: يقيس i_N من النقطة المشتركة نحو المنبع، فشعاعه في فرينل هو i1 + i2 + i3.
  b.add("ammeter", 36, 13, { vertical: true, reversed: true, label: "AN", props: ac });
  if (neutralSwitch) b.add("switch", 34, 17, { label: "KN", props: { closed: true } });
  b.wire([11, 3], [20, 3]);
  b.wire([11, 5], [26, 5]);
  b.wire([11, 7], [32, 7]);
  b.wire([5, 9], [36, 9]);
  // نزلات الأطوار (تقطع الخطوط الأخرى دون أن تتصل بها).
  b.wire([20, 3], [20, 13]);
  b.wire([26, 5], [26, 13]);
  b.wire([32, 7], [32, 13]);
  b.wire([17, 13], [20, 13]);
  b.wire([17, 17], [32, 17]);
  if (!neutralSwitch) b.wire([32, 17], [36, 17]);
  b.wire([36, 17], [36, 15]);
  b.wire([36, 11], [36, 9]);
}

// منصة الاستطاعة: حمولة نجمية متوازنة R = 40 Ω و Lω = 30 Ω في كل طور (Z = 50 Ω، cos φ = 0.8)، بديلًا عن
// محرك. الخطوط متباعدة حتى تتسع الوشيعة الفولطمترية للواطمتر: L1 على y = 3، L2 على y = 9، L3 على y = 15.
// الواطمتر W1 في (12, 3) على L1، و W2 في (20, 9) على L2 (طريقة الواطمترين)، والأمبيرمتر A1 في (25, 3)،
// والفولطمتر U12 في (37, 6). الحمولة: نزلات في x = 40 و 46 و 52، R في y = 21، L في y = 27، والنقطة المشتركة
// على y = 29 (موصولة بالحيادي في «neutral»). bank: مكثفات تحسين معامل الاستطاعة على المثلث في x = 28 و 31 و 34.
const RL_LOAD = { r: 40, l: 30 / (100 * Math.PI) };
type PowerBench = { neutral: boolean; method: "one" | "two"; bank?: number };
function powerBench(b: Builder, { neutral, method, bank }: PowerBench) {
  const ac = { ac: true };
  threePhaseSource(b);
  b.add("wattmeter", 12, 3, { label: "W1" });
  if (method === "two") b.add("wattmeter", 20, 9, { label: "W2" });
  b.add("ammeter", 25, 3, { label: "A1", props: ac });
  b.add("voltmeter", 37, 6, { vertical: true, label: "U12", props: ac });
  if (neutral) b.add("voltmeter", 31, 21, { vertical: true, label: "V1", props: ac });
  for (const [k, x] of [[1, 40], [2, 46], [3, 52]]) {
    b.add("resistor", x, 21, { vertical: true, label: `R${k}`, props: { resistance: RL_LOAD.r } });
    b.add("inductor", x, 27, { vertical: true, label: `L${k}`, props: { inductance: RL_LOAD.l } });
    b.wire([x, 23], [x, 25]);
  }
  if (bank) {
    b.add("capacitor", 28, 6, { vertical: true, label: "C12", props: { capacitance: bank } });
    b.add("capacitor", 31, 12, { vertical: true, label: "C23", props: { capacitance: bank } });
    b.add("capacitor", 34, 6, { vertical: true, label: "C31", props: { capacitance: bank } });
  }

  // الخطوط: L2 و L3 ينزلان بعد المنبع إلى y = 9 و y = 15.
  b.wire([5, 3], [10, 3]);
  b.wire([14, 3], [23, 3]);
  b.wire([27, 3], [40, 3]);
  b.wire([5, 5], [7, 5], [7, 9], method === "two" ? [18, 9] : [46, 9]);
  if (method === "two") b.wire([22, 9], [46, 9]);
  b.wire([5, 7], [6, 7], [6, 15], [52, 15]);
  // W1: الوشيعة الفولطمترية من L1 (قبل الوشيعة الأمبيرمترية) إلى الحيادي، أو إلى L3 في طريقة الواطمترين.
  b.wire([11, 5], [9, 5], [9, 3]);
  b.wire([13, 5], method === "two" ? [13, 15] : [13, 29]);
  // W2: من L2 إلى L3.
  if (method === "two") {
    b.wire([19, 11], [17, 11], [17, 9]);
    b.wire([21, 11], [21, 15]);
  }
  b.wire([37, 3], [37, 4]);
  b.wire([37, 8], [37, 9]);
  if (neutral) {
    b.wire([31, 3], [31, 19]);
    b.wire([31, 23], [31, 29]);
  }
  if (bank) {
    b.wire([28, 3], [28, 4]);
    b.wire([28, 8], [28, 9]);
    b.wire([31, 9], [31, 10]);
    b.wire([31, 14], [31, 15]);
    b.wire([34, 3], [34, 4]);
    b.wire([34, 8], [34, 15]);
  }
  // نزلات الأطوار (تقطع الخطوط الأخرى دون أن تتصل بها) والنقطة المشتركة.
  b.wire([40, 3], [40, 19]);
  b.wire([46, 9], [46, 19]);
  b.wire([52, 15], [52, 19]);
  if (neutral) b.wire([5, 9], [5, 29], [52, 29]);
  else b.wire([40, 29], [52, 29]);
}

// منصة اختبار المحول. الأولي: المولد G (عمودي في (0, 7))، الواطمتر W1 في (6, 2)، الأمبيرمتر A1، الفولطمتر V1،
// ثم المحول TR في (25, 4): P1 (22,2) P2 (22,6) S1 (28,2) S2 (28,6). الخط العلوي y = 2 والسفلي y = 12.
// الثانوي: «open» (فولطمتر V2 فقط)، «short» (A2 يقصر الثانوي)، أو «load» (A2، W2، V2، القاطعة K والحمولة RL).
// وشيعتا التوتر في الواطمترين موصولتان قبل وشيعة التيار (تركيب أمامي): الوشيعة الأمبيرمترية مثالية.
// كل الأجهزة في وضع AC (القيم المنتجة).
type Bench = { u1: number; secondary: "open" | "short" | "load"; wattmeters: boolean; load?: number };
function transformerBench(b: Builder, { u1, secondary, wattmeters, load = 4 }: Bench) {
  const ac = { ac: true };
  b.add("ac_source", 0, 7, { vertical: true, label: "G", props: { voltage: u1, frequency: 50 } });
  if (wattmeters) b.add("wattmeter", 6, 2, { label: "W1" });
  b.add("ammeter", 12, 2, { label: "A1", props: ac });
  b.add("voltmeter", 17, 7, { vertical: true, label: "V1", props: ac });
  b.add("transformer", 25, 4, { label: "TR" });
  b.add("ammeter", 32, 2, { label: "A2", props: ac });
  if (secondary === "load") {
    if (wattmeters) b.add("wattmeter", 38, 2, { label: "W2" });
    b.add("switch", 44, 2, { label: "K", props: { closed: true } });
    b.add("resistor", 48, 7, { vertical: true, label: "RL", props: { resistance: load } });
  }
  if (secondary !== "short") b.add("voltmeter", 41, 7, { vertical: true, label: "V2", props: ac });

  // الأولي.
  b.wire([0, 5], [0, 2], wattmeters ? [4, 2] : [10, 2]);
  if (wattmeters) {
    b.wire([8, 2], [10, 2]);
    b.wire([5, 4], [3, 4], [3, 2]);
    b.wire([7, 4], [7, 12]);
  }
  b.wire([14, 2], [22, 2]);
  b.wire([17, 2], [17, 5]);
  b.wire([17, 9], [17, 12]);
  b.wire([0, 9], [0, 12], [22, 12], [22, 6]);

  // الثانوي.
  b.wire([28, 2], [30, 2]);
  if (secondary === "short") {
    b.wire([34, 2], [34, 12], [28, 12], [28, 6]);
    return;
  }
  const end = secondary === "load" ? 48 : 41;
  b.wire([28, 6], [28, 12], [end, 12]);
  if (secondary === "load" && wattmeters) {
    b.wire([34, 2], [36, 2]);
    b.wire([40, 2], [42, 2]);
    b.wire([37, 4], [35, 4], [35, 2]);
    b.wire([39, 4], [39, 12]);
  } else {
    b.wire([34, 2], secondary === "load" ? [42, 2] : [41, 2]);
  }
  b.wire([41, 2], [41, 5]);
  b.wire([41, 9], [41, 12]);
  if (secondary === "load") {
    b.wire([46, 2], [48, 2], [48, 5]);
    b.wire([48, 9], [48, 12]);
  }
}

// جسر غريتز: المولد المتناوب (12 V، 50 Hz) عمودي في (0, 6)، والثنائيات الأربعة بين x = 6 و x = 10.
// S+ = العمود x = 12 (الخط السفلي y = 10)، S− = العمود x = 14 (الخط العلوي y = 6).
// الحمولة R والمقياسان (ومكثفة التنعيم C إن وُجدت) بينهما، مُدارة لتقرأ موجبًا، ثم راسم الاهتزاز.
function graetzBridge(b: Builder, capacitance?: number) {
  b.add("ac_source", 0, 6, { vertical: true, label: "G", props: { voltage: 12, frequency: 50 } });
  b.add("diode", 8, 2, { label: "D1", props: IDEAL_DIODE });
  b.add("diode", 8, 6, { label: "D3", reversed: true, props: IDEAL_DIODE });
  b.add("diode", 8, 10, { label: "D2", props: IDEAL_DIODE });
  b.add("diode", 8, 14, { label: "D4", reversed: true, props: IDEAL_DIODE });
  b.add("resistor", 18, 8, { vertical: true, reversed: true, label: "R", props: { resistance: 100 } });
  b.add("voltmeter", 22, 8, { vertical: true, reversed: true, label: "VD" });
  b.add("voltmeter", 26, 8, { vertical: true, reversed: true, label: "VA", props: { ac: true } });
  if (capacitance) b.add("capacitor", 30, 8, { vertical: true, reversed: true, label: "C", props: { capacitance } });
  const right = capacitance ? 30 : 26;
  const sx = right + 14;
  // الراسم: Y1 (sx−3, 7) على S+، و ⏚ (sx, 11) على S−. Y2 غير موصول.
  b.add("oscilloscope", sx, 8, { label: "Osc" });
  b.wire([6, 2], [6, 6]);
  b.wire([6, 10], [6, 14]);
  b.wire([0, 4], [6, 4]);
  b.wire([0, 8], [0, 12], [6, 12]);
  b.wire([10, 2], [12, 2], [12, 10], [10, 10]);
  b.wire([10, 6], [14, 6], [14, 14], [10, 14]);
  b.wire([14, 6], [right, 6]);
  b.wire([12, 10], [right, 10]);
  b.wire([right, 10], [sx - 4, 10], [sx - 4, 7], [sx - 3, 7]);
  b.wire([right, 6], [sx + 3, 6], [sx + 3, 12], [sx, 12], [sx, 11]);
}

// طابق تبديل: قاطعة K من خط التغذية، مقاومة القاعدة RB، الترانزستور T، ومصباح H في دارة المجمع.
// التغذية VCC في (4, 8)، الخط العلوي y = 1 والسفلي y = 14. الترانزستور في (bx, 10):
// القاعدة (bx−2, 10)، المجمع (bx+1, 8)، الباعث (bx+1, 12).
// العناصر تُوضع كلها قبل الأسلاك: تدوير عنصر موصول يسحب أسلاكه معه.
type Stage = { bx: number; kind: "npn" | "darlington"; n: string; rb: number; lampPower: number };
function switchStages(b: Builder, stages: Stage[]) {
  b.add("dc_source", 4, 8, { vertical: true, label: "VCC", props: { voltage: 12 } });
  for (const s of stages) {
    b.add("switch", s.bx - 6, 4, { vertical: true, label: `K${s.n}` });
    b.add("resistor", s.bx - 4, 10, { label: `RB${s.n}`, props: { resistance: s.rb } });
    b.add(s.kind, s.bx, 10, { label: `T${s.n}` });
    b.add("lamp", s.bx + 1, 4, { vertical: true, label: `H${s.n}`, props: { ratedVoltage: 12, ratedPower: s.lampPower } });
  }
  const end = stages[stages.length - 1].bx + 1;
  b.wire([4, 6], [4, 1], [end, 1]);
  b.wire([4, 10], [4, 14], [end, 14]);
  for (const { bx } of stages) {
    b.wire([bx - 6, 1], [bx - 6, 2]);
    b.wire([bx - 6, 6], [bx - 6, 10]);
    b.wire([bx + 1, 1], [bx + 1, 2]);
    b.wire([bx + 1, 6], [bx + 1, 8]);
    b.wire([bx + 1, 12], [bx + 1, 14]);
  }
}

// هيكل مشترك لدارتي NE555: المولد، خطا التغذية (y = 1) والأرضي (y = 19)، VCC و GND، RST بـ VCC،
// مكثفة 10 nF على CV، ومصباح على المخرج. المؤقت في (26, 9).
// سلك RST يقطع سلك المخرج دون أن يتصل به (لا نقطة لحام عند التقاطع).
function timerSkeleton(b: Builder) {
  b.add("dc_source", 4, 10, { vertical: true, label: "G", props: { voltage: 12 } });
  b.add("timer555", 26, 9, { label: "U1" });
  b.wire([4, 8], [4, 1], [32, 1]);
  b.wire([4, 12], [4, 19], [38, 19]);
  b.wire([26, 5], [26, 1]);
  b.wire([26, 13], [26, 19]);
  b.wire([30, 9], [32, 9], [32, 1]);
  // مصباح 12 V / 1.2 W: 100 mA، أقل من 200 mA التي يتحملها مخرج NE555.
  b.add("lamp", 36, 11, { vertical: true, label: "H", props: { ratedVoltage: 12, ratedPower: 1.2 } });
  b.wire([30, 7], [36, 7], [36, 9]);
  b.wire([36, 13], [36, 19]);
  b.add("capacitor", 30, 15, { vertical: true, label: "C2", props: { capacitance: 10e-9 } });
  b.wire([30, 11], [30, 13]);
  b.wire([30, 17], [30, 19]);
}

export type CircuitTemplate = {
  slug: string;
  title: string;
  category: TemplateCategory;
  summary: string;
  explanation: string[];
  tryThis: string[];
  lessonSlugs: string[];
  status: "draft" | "published";
  circuit: Circuit;
};

const T = (t: Omit<CircuitTemplate, "status">): CircuitTemplate => ({ status: "draft", ...t });

export const TEMPLATES: CircuitTemplate[] = [
  // ---------------- المنطق التعاقبي ----------------
  T({
    slug: "logic-gates-truth-table",
    title: "البوابات المنطقية وجدول الحقيقة",
    category: "sequential-logic",
    summary: "مدخلان A و B يغذيان ثلاث بوابات (ET و OU و OU المقصية) في الوقت نفسه.",
    explanation: [
      "كل بوابة تحسب مخرجها من المدخلين فورًا: ET تعطي 1 فقط إذا كان A = 1 و B = 1، و OU تعطي 1 إذا كان أحدهما على الأقل 1، و OU المقصية تعطي 1 إذا اختلف المدخلان.",
      "غيّر A و B لتملأ جدول الحقيقة لكل بوابة: أربع حالات (00، 01، 10، 11).",
    ],
    tryThis: ["املأ جدول الحقيقة للبوابات الثلاث.", "استبدل بوابة ET ببوابة NON-ET وقارن المخرجين."],
    lessonSlugs: ["memory-electronic"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 5, 4, { label: "A" });
      b.add("logic_input", 5, 8, { label: "B" });
      b.add("and_gate", 14, 2, { label: "ET" });
      b.add("or_gate", 14, 6, { label: "OU" });
      b.add("xor_gate", 14, 10, { label: "XOR" });
      b.wire([7, 4], [9, 4]);
      b.wire([9, 1], [9, 9]);
      b.wire([9, 1], [11, 1]);
      b.wire([9, 5], [11, 5]);
      b.wire([9, 9], [11, 9]);
      b.wire([7, 8], [10, 8]);
      b.wire([10, 3], [10, 11]);
      b.wire([10, 3], [11, 3]);
      b.wire([10, 7], [11, 7]);
      b.wire([10, 11], [11, 11]);
      b.add("logic_probe", 19, 2, { label: "S1" });
      b.add("logic_probe", 19, 6, { label: "S2" });
      b.add("logic_probe", 19, 10, { label: "S3" });
    }),
  }),
  T({
    slug: "nor-memory",
    title: "تجسيد الذاكرة ببوابتين NON-OU",
    category: "sequential-logic",
    summary: "بوابتان NON-OU متصالبتان تكوّنان ذاكرة: القلاب RS المبني من البوابات.",
    explanation: [
      "مخرج كل بوابة يعود إلى مدخل البوابة الأخرى (تغذية راجعة)، فتحافظ الدارة على حالتها حتى بعد زوال الأمر: هذه هي وظيفة الذاكرة.",
      "عند التشغيل تكون الحالة مجهولة (؟) لأن الدارة لم تُضبط بعد. S = 1 يضبط Q = 1 (تسجيل)، و R = 1 يمحو Q = 0. عندما يعود S و R إلى 0 تبقى Q على حالها.",
      "الحالة S = R = 1 ممنوعة: المخرجان Q و Q̄ يصبحان 0 معًا.",
    ],
    tryThis: ["اضغط S ثم أعده إلى 0: هل تتغير Q؟", "جرّب S = R = 1 ولاحظ Q و Q̄."],
    lessonSlugs: ["memory-electronic", "rs-latch"],
    circuit: buildCircuit((b) => {
      b.add("nor_gate", 14, 4, { label: "N1" });
      b.add("nor_gate", 14, 10, { label: "N2" });
      b.add("logic_input", 9, 3, { label: "R" });
      b.add("logic_input", 9, 11, { label: "S" });
      b.wire([17, 4], [19, 4], [19, 7], [9, 7], [9, 9], [11, 9]);
      b.wire([17, 10], [20, 10], [20, 6], [10, 6], [10, 5], [11, 5]);
      b.add("logic_probe", 21, 4, { label: "Q" });
      b.add("logic_probe", 22, 10, { label: "Q̄" });
    }),
  }),
  T({
    slug: "rs-latch",
    title: "القلاب RS",
    category: "sequential-logic",
    summary: "القلاب RS كعلبة جاهزة: تسجيل، محو، حفظ، وحالة ممنوعة.",
    explanation: [
      "S (Set) يضع Q في 1، و R (Reset) يضعها في 0، و S = R = 0 يحفظ الحالة السابقة. القلاب هنا يعمل بالمستوى: يستجيب فور تغير المدخلين.",
      "الحالة S = R = 1 ممنوعة. في التطبيقات تُحل بإعطاء الأولوية لأحد المدخلين (أولوية التسجيل أو أولوية المحو).",
    ],
    tryThis: ["املأ جدول تشغيل القلاب RS.", "ارسم المخطط الزمني لـ Q عند تتابع S ثم R."],
    lessonSlugs: ["rs-latch"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 5, { label: "S" });
      b.add("logic_input", 9, 7, { label: "R" });
      b.add("rs_latch", 14, 6, { label: "B1" });
      b.add("logic_probe", 19, 5, { label: "Q" });
      b.add("logic_probe", 19, 7, { label: "Q̄" });
    }),
  }),
  T({
    slug: "d-flipflop",
    title: "القلاب D",
    category: "sequential-logic",
    summary: "القلاب D: Q تنسخ D عند الجبهة الصاعدة للساعة C فقط.",
    explanation: [
      "القلاب D تزامني: لا يتغير مخرجه إلا لحظة صعود الساعة C من 0 إلى 1، فيأخذ Q قيمة D في تلك اللحظة.",
      "إذا تغير D والساعة ثابتة فلا يحدث شيء: هذا ما يجعل القلاب D ذاكرة لبت واحد.",
    ],
    tryThis: ["ضع D = 1 ثم انقر C مرتين (0 ← 1 ← 0).", "غيّر D والساعة C = 1 ثابتة: هل تتغير Q؟"],
    lessonSlugs: ["synchronous-flipflops"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 5, { label: "D" });
      b.add("logic_input", 9, 7, { label: "C" });
      b.add("d_flipflop", 14, 6, { label: "B1" });
      b.add("logic_probe", 19, 5, { label: "Q" });
      b.add("logic_probe", 19, 7, { label: "Q̄" });
    }),
  }),
  T({
    slug: "jk-flipflop",
    title: "القلاب JK",
    category: "sequential-logic",
    summary: "القلاب JK بساعة يدوية: حفظ، وضع في 1، وضع في 0، وعكس الحالة.",
    explanation: [
      "عند كل جبهة صاعدة للساعة C: J = K = 0 حفظ، J = 1 و K = 0 وضع في 1، J = 0 و K = 1 وضع في 0، J = K = 1 عكس الحالة.",
      "الحالة J = K = 1 هي ما يُستعمل في العدادات اللاتزامنية: القلاب يقسم تواتر الساعة على 2.",
    ],
    tryThis: ["جرّب الحالات الأربع لـ J و K.", "ضع J = K = 1 وانقر C عدة مرات."],
    lessonSlugs: ["synchronous-flipflops"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 4, { label: "J" });
      b.add("logic_input", 9, 6, { label: "C" });
      b.add("logic_input", 9, 8, { label: "K" });
      b.add("jk_flipflop", 14, 6, { label: "B1" });
      b.add("logic_probe", 19, 5, { label: "Q" });
      b.add("logic_probe", 19, 7, { label: "Q̄" });
    }),
  }),
  T({
    slug: "t-flipflop-divider",
    title: "القلاب T مقسّم تواتر",
    category: "sequential-logic",
    summary: "قلاب T مدخله T = 1 تغذيه ساعة: تواتر Q نصف تواتر الساعة.",
    explanation: [
      "عند كل جبهة صاعدة للساعة يعكس القلاب T حالته (لأن T = 1)، فيحتاج Q إلى دورتين من الساعة ليكمل دورة واحدة.",
      "انظر المخطط الزمني أسفل اللوحة: دور Q ضعف دور الساعة، أي أن تواتره نصف تواتر الساعة.",
    ],
    tryThis: ["قِس دور Q في المخطط الزمني وقارنه بدور الساعة.", "ضع T = 0: ماذا يحدث لـ Q؟"],
    lessonSlugs: ["synchronous-flipflops", "async-counter-jk"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 5, { label: "T", props: { high: true } });
      b.add("clock", 9, 7, { label: "H", props: { frequency: 1 } });
      b.add("t_flipflop", 14, 6, { label: "B1" });
      b.add("logic_probe", 19, 5, { label: "Q" });
    }),
  }),
  T({
    slug: "ripple-counter-3bit",
    title: "عداد لاتزامني بثلاثة قلابات (دورة كاملة)",
    category: "sequential-logic",
    summary: "ثلاثة قلابات T (تكافئ JK مع J = K = 1) تعد من 0 إلى 7.",
    explanation: [
      "القلاب الأول تغذيه الساعة، وكل قلاب تالٍ يأخذ ساعته من Q̄ القلاب السابق: لذلك يسمى العداد «لاتزامنيًا»، فالقلابات لا تتغير في اللحظة نفسها.",
      "اقرأ العدد ثنائيًا Q3 Q2 Q1 (Q1 هو البت الأقل وزنًا): 000، 001، 010، ... 111 ثم يعود إلى 000. دورة كاملة من 8 حالات.",
      "القلاب T مع T = 1 يكافئ القلاب JK مع J = K = 1.",
    ],
    tryThis: ["تتبع العد بالخطوات (زر «خطوة») وسجّل Q3 Q2 Q1.", "ارسم المخطط الزمني لـ Q1 و Q2 و Q3 وقارنه بالمخطط في كتابك."],
    lessonSlugs: ["async-counter-jk"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 5, 6, { label: "1", props: { high: true } });
      b.add("clock", 7, 11, { label: "H", props: { frequency: 1 } });
      b.add("t_flipflop", 12, 10, { label: "B1" });
      b.add("t_flipflop", 22, 10, { label: "B2" });
      b.add("t_flipflop", 32, 10, { label: "B3" });
      b.wire([7, 6], [29, 6]);
      b.wire([9, 9], [9, 6]);
      b.wire([19, 9], [19, 6]);
      b.wire([29, 9], [29, 6]);
      b.wire([15, 11], [19, 11]);
      b.wire([25, 11], [29, 11]);
      b.add("logic_probe", 17, 9, { label: "Q1" });
      b.add("logic_probe", 27, 9, { label: "Q2" });
      b.add("logic_probe", 37, 9, { label: "Q3" });
    }),
  }),
  T({
    slug: "counter-mod6",
    title: "عداد بدورة ناقصة (من 0 إلى 5)",
    category: "sequential-logic",
    summary: "عداد 4 بت يُصفَّر عند الوصول إلى 6 بواسطة بوابة ET.",
    explanation: [
      "العدد 6 يكتب ثنائيًا 0110، أي Q1 = 1 و Q2 = 1. بوابة ET تكشف هذه الحالة وتغذي مدخل التصفير R.",
      "عندما يصل العداد إلى 6 يُصفَّر فورًا، فلا تظهر الحالة 6 عمليًا: يعد العداد 0، 1، 2، 3، 4، 5 ثم يعود إلى 0. هذه دورة ناقصة بمعامل 6.",
    ],
    tryThis: ["عدّل الدارة لتعد من 0 إلى 4 (ما الحالة التي يجب كشفها؟).", "تابع قيمة N عند كل جبهة."],
    lessonSlugs: ["async-counter-jk", "counter-7490"],
    circuit: buildCircuit((b) => {
      b.add("clock", 9, 7, { label: "H", props: { frequency: 1 } });
      b.add("counter4", 14, 8, { label: "CT" });
      b.add("and_gate", 22, 8, { label: "ET" });
      b.wire([17, 7], [19, 7]);
      b.wire([17, 9], [19, 9]);
      b.wire([25, 8], [27, 8], [27, 14], [9, 14], [9, 9], [11, 9]);
    }),
  }),
  T({
    slug: "counter-decade",
    title: "عداد عشري (مثل الدارة 7490)",
    category: "sequential-logic",
    summary: "عداد 4 بت يعد من 0 إلى 9 ثم يعود إلى 0: يُصفَّر عند 10.",
    explanation: [
      "العدد 10 يكتب ثنائيًا 1010، أي Q1 = 1 و Q3 = 1. بوابة ET تكشفه وتصفّر العداد، فيعد 10 حالات (من 0 إلى 9).",
      "الدارة المندمجة 7490 تعمل على المبدأ نفسه، ومداخل التصفير موجودة بداخلها.",
    ],
    tryThis: ["تحقق أن العداد لا يتجاوز 9.", "لماذا يكفي كشف Q1 و Q3 دون Q0 و Q2؟"],
    lessonSlugs: ["counter-7490"],
    circuit: buildCircuit((b) => {
      b.add("clock", 9, 7, { label: "H", props: { frequency: 2 } });
      b.add("counter4", 14, 8, { label: "CT" });
      b.add("and_gate", 22, 9, { label: "ET" });
      b.wire([17, 7], [18, 7], [18, 8], [19, 8]);
      b.wire([17, 11], [18, 11], [18, 10], [19, 10]);
      b.wire([25, 9], [27, 9], [27, 14], [9, 14], [9, 9], [11, 9]);
    }),
  }),
  T({
    slug: "rc-charge-discharge",
    title: "شحن المكثفة وتفريغها (الخلية RC)",
    category: "timers",
    summary: "أغلق K1 لتشحن المكثفة عبر R1، ثم افتحه وأغلق K2 لتفرغها عبر R2. راقب المنحنيات أسفل اللوحة.",
    explanation: [
      "عند الشحن لا يقفز توتر المكثفة فورًا: يرتفع تدريجيًا نحو توتر المولد، والشدة تبدأ كبيرة (E / R1) ثم تتناقص نحو الصفر. لاحظ تباطؤ الإلكترونات.",
      "ثابت الزمن τ = R × C: بعد τ يبلغ التوتر حوالي 63 % من E، وبعد 5τ تعتبر المكثفة مشحونة. هنا τ = 10 kΩ × 220 µF = 2.2 s.",
      "عند التفريغ عبر R2 يتناقص التوتر، فيبقى حوالي 37 % منه بعد τ = R2 × C. هذا هو مبدأ المؤجلة بالخلية RC: الزمن يتحدد بقيمتي R و C.",
    ],
    tryThis: [
      "قِس من المنحنى الزمن الذي يبلغ فيه التوتر 63 % من 12 V وقارنه بـ R1 × C.",
      "ضاعف R1: ماذا يحدث لمدة الشحن؟",
      "أبطئ الزمن أو أوقفه مؤقتًا لقراءة القيم بدقة.",
    ],
    lessonSlugs: ["timer-rc"],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 18, 6, { vertical: true, props: { voltage: 12 } });
      b.add("switch", 24, 2, { label: "K1" });
      b.add("resistor", 30, 2, { label: "R1", props: { resistance: 10000 } });
      b.add("capacitor", 34, 6, { vertical: true, label: "C", props: { capacitance: 220e-6 } });
      b.wire([18, 4], [18, 2], [22, 2]);
      b.wire([26, 2], [28, 2]);
      b.wire([32, 2], [34, 2], [34, 4]);
      // الأمبيرمتر يُدار قبل توصيله حتى يدخل التيار من طرفه الأول (قراءة موجبة)، ثم يُرسم السلك السفلي حوله.
      b.add("ammeter", 26, 10, { label: "A1", reversed: true });
      b.wire([34, 8], [34, 10], [28, 10]);
      b.wire([24, 10], [18, 10], [18, 8]);
      b.add("switch", 38, 2, { label: "K2" });
      b.add("resistor", 42, 6, { vertical: true, label: "R2", props: { resistance: 4700 } });
      b.wire([34, 2], [36, 2]);
      b.wire([40, 2], [42, 2], [42, 4]);
      b.wire([42, 8], [42, 10], [34, 10]);
      b.add("voltmeter", 38, 7, { vertical: true, label: "V1" });
      b.wire([34, 4], [38, 4], [38, 5]);
      b.wire([38, 9], [38, 10]);
    }),
  }),
  T({
    slug: "ne555-astable",
    title: "ساعة غير مستقرة بالدارة NE555 (Astable)",
    category: "timers",
    summary: "شغّل الدارة: المصباح يومض نحو مرة في الثانية. راقب توتر المكثفة C1 ومخرج المؤقت في المنحنيات، ولوحة «داخل المؤقت».",
    explanation: [
      "عند التشغيل تكون C1 فارغة، فـ TRIG أقل من 1/3 VCC: المقارن 1 يضبط القلاب، فيصبح المخرج عاليًا ويُحصر ترانزستور التفريغ. تشحن C1 عبر R1 و R2.",
      "عندما يبلغ توتر C1 الثلثين، أي 2/3 VCC = 8 V، يُفعَّل المقارن 2 فيصفّر القلاب: المخرج 0 V، والترانزستور يتشبع فتفرغ C1 عبر R2 وحدها نحو المربط DIS.",
      "عندما ينزل التوتر إلى الثلث، أي 1/3 VCC = 4 V، يُضبط القلاب من جديد. وهكذا تتأرجح C1 بين 4 V و 8 V، والمخرج إشارة مربعة لا تستقر أبدًا: هذه ساعة.",
      "مدة الحالة العالية tH = 0.69 × (R1 + R2) × C1، أي حوالي 0.54 s. ومدة الحالة المنخفضة tL = 0.69 × R2 × C1، أي حوالي 0.47 s. والتردد f = 1.44 / ((R1 + 2 R2) × C1)، أي حوالي 0.99 Hz.",
      "المكثفة C2 (10 nF) على المربط CV تحمي العتبتين من الاضطرابات، ولا تغيّر الأزمنة.",
    ],
    tryThis: [
      "قِس من المنحنى مدتي الحالتين العالية والمنخفضة وقارنهما بالقانون. لاحظ أن الدورة الأولى أطول: C1 تبدأ من 0 V لا من 4 V.",
      "ضاعف C1: ماذا يحدث للتردد؟",
      "اجعل R2 أكبر بكثير من R1: تقترب مدة الحالة العالية من مدة الحالة المنخفضة.",
      "صِل RST بالأرضي بدل VCC: يتوقف الوميض ويبقى المخرج 0 V.",
    ],
    lessonSlugs: ["ne555", "ne555-clock"],
    circuit: buildCircuit((b) => {
      timerSkeleton(b);
      b.add("resistor", 14, 4, { vertical: true, label: "R1", props: { resistance: 10_000 } });
      b.wire([14, 1], [14, 2]);
      b.wire([14, 6], [14, 11], [22, 11]);
      b.add("resistor", 14, 13, { vertical: true, label: "R2", props: { resistance: 68_000 } });
      // العقدة TRIG = THR = C1. سلكها العمودي يقطع سلك DIS دون أن يتصل به.
      b.wire([14, 15], [18, 15]);
      b.wire([18, 15], [18, 7], [22, 7]);
      b.wire([18, 9], [22, 9]);
      b.add("capacitor", 18, 17, { vertical: true, label: "C1", props: { capacitance: 10e-6 } });
    }),
  }),
  T({
    slug: "ne555-monostable",
    title: "مؤجلة أحادية الاستقرار بالدارة NE555 (Monostable)",
    category: "timers",
    summary: "شغّل الدارة ثم اضغط على الزر BP ضغطة قصيرة: يشتعل المصباح مدة محددة (حوالي 1.1 s) ثم ينطفئ وحده.",
    explanation: [
      "في الراحة يكون TRIG موصولًا بـ VCC عبر Rp، فالمقارن 1 غير مفعّل. القلاب في الحالة 0: المخرج 0 V والترانزستور مشبع، فيبقى توتر C1 صفرًا. هذه هي الحالة المستقرة الوحيدة.",
      "الضغط على BP ينزل TRIG تحت 1/3 VCC: يُضبط القلاب، فيصبح المخرج عاليًا ويُحصر الترانزستور، وتبدأ C1 بالشحن عبر R.",
      "عندما يبلغ توتر C1 الثلثين، أي 2/3 VCC = 8 V، يصفّر المقارن 2 القلاب: يعود المخرج إلى 0 V وتفرغ C1 فورًا عبر DIS. تعود الدارة إلى حالتها المستقرة وتنتظر ضغطة جديدة.",
      "مدة التأجيل T = 1.1 × R × C1 = 1.1 × 100 kΩ × 10 µF، أي حوالي 1.1 s. لا تتعلق بمدة الضغط ما دامت الضغطة أقصر من T.",
    ],
    tryThis: [
      "قِس مدة اشتعال المصباح من منحنى U1 OUT وقارنها بـ 1.1 × R × C1.",
      "ضاعف R: كم تصبح مدة التأجيل؟",
      "اضغط مرة ثانية أثناء التأجيل: لا يتغير شيء، لأن القلاب مضبوط أصلًا.",
      "اضغط على الزر مطولًا (أكثر من 1.1 s): يبقى المخرج عاليًا ما دام TRIG منخفضًا، لأن للمقارن 1 الأولوية على المقارن 2.",
    ],
    lessonSlugs: ["ne555", "timer-ne555"],
    circuit: buildCircuit((b) => {
      timerSkeleton(b);
      b.add("resistor", 16, 4, { vertical: true, label: "R", props: { resistance: 100_000 } });
      b.wire([16, 1], [16, 2]);
      // العقدة THR = DIS = C1.
      b.wire([16, 6], [16, 11], [22, 11]);
      b.wire([16, 9], [22, 9]);
      b.add("capacitor", 16, 15, { vertical: true, label: "C1", props: { capacitance: 10e-6 } });
      b.wire([16, 11], [16, 13]);
      b.wire([16, 17], [16, 19]);
      // TRIG مسحوب إلى VCC بـ Rp، والزر BP ينزله إلى GND. سلكه يقطع سلك R دون أن يتصل به.
      b.add("resistor", 10, 4, { vertical: true, label: "Rp", props: { resistance: 10_000 } });
      b.wire([10, 1], [10, 2]);
      b.wire([10, 6], [10, 7], [22, 7]);
      b.add("push_button", 10, 11, { vertical: true, label: "BP" });
      b.wire([10, 7], [10, 9]);
      b.wire([10, 13], [10, 19]);
    }),
  }),
  T({
    slug: "counting-timer-ne555",
    title: "مؤجلة بالعد: ساعة NE555 تقود عدادًا",
    category: "timers",
    summary:
      "شغّل الدارة: الساعة NE555 تعطي نبضة كل ثانية تقريبًا، والعداد CT يعدها. عند N = 5 يشتعل المبيّن FIN وتتوقف الساعة. ضع RAZ على 1 ثم على 0 لإعادة التأجيل.",
    explanation: [
      "هذه دارة مختلطة: الساعة NE555 (جزء كهربائي، تغذية 5 V) تقود العداد CT (جزء منطقي). مخرجها OUT يدخل مدخل الساعة C في العداد، فيزيد العداد بواحد عند كل جبهة صاعدة.",
      "التأجيل بالعد: T = N × Th، حيث Th دور الساعة و N عدد النبضات. هنا Th = 0.69 × (R1 + 2 R2) × C1، أي حوالي 1 s، و N = 5، فالتأجيل حوالي 5 s.",
      "العدد 5 يكتب ثنائيًا 0101، أي Q0 = 1 و Q2 = 1. بوابة ET تكشف هذه الحالة: مخرجها يصبح 1 فيشتعل المبيّن FIN، وهذه نهاية التأجيل.",
      "مخرج ET يمر أيضًا عبر البوابة NON إلى المربط RST: عند نهاية التأجيل يصبح RST = 0 فتتوقف الساعة، ويبقى العداد على 5 والمبيّن FIN مشتعلًا.",
      "لإعادة التأجيل: ضع RAZ على 1 فيُصفَّر العداد (مدخل R يعمل بالمستوى) وتعود الساعة للعمل، ثم أعده إلى 0 فيبدأ العد من جديد.",
      "ميزة التأجيل بالعد: المدة تتحدد بعدد صحيح من النبضات، فيمكن الحصول على مدد طويلة بساعة سريعة، وتغيير المدة بتغيير N فقط.",
    ],
    tryThis: [
      "قِس من المخطط الزمني الزمن بين بداية التشغيل واشتعال FIN، وقارنه بـ 5 × Th. لاحظ أن الدورة الأولى أطول قليلًا: C1 تبدأ من 0 V.",
      "عدّل الكشف ليكون N = 3: أي مخرجين يجب أن تكشفهما بوابة ET؟",
      "ضاعف C1: كم تصبح مدة التأجيل؟",
      "تابع قيمة N على العداد ولوحة «داخل المؤقت» عند نهاية التأجيل.",
    ],
    lessonSlugs: ["timer-counters"],
    circuit: buildCircuit((b) => {
      // الساعة NE555 في (20, 9): TRIG (16,7) THR (16,9) DIS (16,11) — OUT (24,7) RST (24,9) CV (24,11).
      b.add("dc_source", 2, 10, { vertical: true, label: "G", props: { voltage: 5 } });
      b.add("timer555", 20, 9, { label: "U1" });
      b.wire([2, 8], [2, 1], [20, 1]);
      b.wire([2, 12], [2, 19], [24, 19]);
      b.wire([20, 5], [20, 1]);
      b.wire([20, 13], [20, 19]);
      b.add("resistor", 8, 4, { vertical: true, label: "R1", props: { resistance: 10_000 } });
      b.wire([8, 1], [8, 2]);
      b.wire([8, 6], [8, 11], [16, 11]);
      b.add("resistor", 8, 13, { vertical: true, label: "R2", props: { resistance: 68_000 } });
      // العقدة TRIG = THR = C1. سلكها العمودي يقطع سلك DIS دون أن يتصل به.
      b.wire([8, 15], [12, 15]);
      b.wire([12, 15], [12, 7], [16, 7]);
      b.wire([12, 9], [16, 9]);
      b.add("capacitor", 12, 17, { vertical: true, label: "C1", props: { capacitance: 10e-6 } });
      b.add("capacitor", 24, 15, { vertical: true, label: "C2", props: { capacitance: 10e-9 } });
      b.wire([24, 11], [24, 13]);
      b.wire([24, 17], [24, 19]);
      // الجزء المنطقي: العداد CT في (34, 8): C (31,7) R (31,9) — Q0 (37,5) Q1 (37,7) Q2 (37,9) Q3 (37,11).
      b.add("counter4", 34, 8, { label: "CT" });
      b.wire([24, 7], [31, 7]);
      b.add("logic_input", 28, 9, { label: "RAZ" });
      b.wire([30, 9], [31, 9]);
      b.add("and_gate", 42, 8, { label: "ET" });
      b.wire([37, 5], [38, 5], [38, 7], [39, 7]);
      b.wire([37, 9], [39, 9]);
      b.add("logic_probe", 49, 8, { label: "FIN" });
      b.wire([45, 8], [47, 8]);
      // ET → NON → RST: البوابة مقلوبة (مدخلها يمينًا ومخرجها يسارًا).
      b.add("not_gate", 28, 13, { label: "NON", reversed: true });
      b.wire([46, 8], [46, 15], [31, 15], [31, 13]);
      b.wire([25, 13], [25, 9], [24, 9]);
    }),
  }),

  // ---------------- الثنائيات والترانزستورات ----------------
  T({
    slug: "led-resistor",
    title: "الثنائي الضوئي ومقاومة الحماية",
    category: "electronics",
    summary: "شغّل الدارة وأغلق K: يضيء الثنائي الضوئي. مقاومة الحماية R تحدد شدته.",
    explanation: [
      "الثنائي الضوئي (LED) لا يمرر التيار إلا في اتجاه واحد (من A إلى K)، وعندما يمر يبقى توتره ثابتًا تقريبًا، حوالي 2 V. هذا هو توتر العتبة Vf.",
      "لا يُوصل الثنائي مباشرة بالمولد: الشدة تصبح كبيرة جدًا فيحترق. نضع مقاومة حماية R على التسلسل، فيأخذ الثنائي Vf وتأخذ R الباقي.",
      "قانون المقاومة: R = (E − Vf) / I. هنا E = 5 V و Vf = 2 V والشدة الاسمية I = 20 mA، فـ R = 3 / 0.02 = 150 Ω.",
    ],
    tryThis: [
      "انقر على الثنائي وتحقق من قيم I و U في لوحة الخصائص: هل I = 20 mA و U = 2 V؟",
      "اجعل R = 47 Ω: ماذا يقول التحذير؟ احسب الشدة بنفسك.",
      "اجعل R = 470 Ω: كم تصبح نسبة الإضاءة؟",
      "دوّر الثنائي (اقلب اتجاهه): لماذا لا يضيء؟",
    ],
    lessonSlugs: [],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 4, 6, { vertical: true, label: "E", props: { voltage: 5 } });
      b.add("switch", 8, 2, { label: "K" });
      b.add("resistor", 14, 2, { label: "R", props: { resistance: 150 } });
      b.add("led", 18, 5, { vertical: true, label: "LED" });
      b.wire([4, 4], [4, 2], [6, 2]);
      b.wire([10, 2], [12, 2]);
      b.wire([16, 2], [18, 2], [18, 3]);
      b.wire([18, 7], [18, 9], [4, 9], [4, 8]);
    }),
  }),
  T({
    slug: "transistor-switch",
    title: "الترانزستور في التبديل (محصور / مشبع)",
    category: "electronics",
    summary: "شغّل الدارة وأغلق K: تيار صغير في القاعدة يشعل مصباحًا في دارة المجمع. انقر على الترانزستور لترى IB و IC و VCE.",
    explanation: [
      "عندما تكون K مفتوحة لا يمر تيار في القاعدة (IB = 0)، فالترانزستور محصور: IC = 0 والمصباح منطفئ. يتصرف كقاطعة مفتوحة بين C و E.",
      "عندما تُغلق K: IB = (12 − 0.7) / 10 kΩ، أي حوالي 1.1 mA. لو كان خطيًا لكان IC = β × IB = 113 mA، لكن المصباح لا يأخذ أكثر من حوالي 98 mA.",
      "لذلك الترانزستور مشبع: VCE ≈ 0.2 V، ويأخذ المصباح كل التوتر تقريبًا. يتصرف كقاطعة مغلقة. شرط الإشباع: IB > IC / β.",
      "هذا مبدأ تضخيم الاستطاعة: تيار قاعدة حوالي 1 mA يتحكم في تيار حوالي 100 mA، أي في استطاعة 1.2 W.",
    ],
    tryThis: [
      "اجعل RB = 47 kΩ: الترانزستور يصبح خطيًا، والمصباح خافتًا. تحقق من أن IC = β × IB.",
      "احسب أكبر قيمة لـ RB تبقي الترانزستور مشبعًا: RB < (12 − 0.7) × β / IC.",
      "قارن الاستطاعة في القاعدة (VBE × IB) بالاستطاعة في المصباح.",
    ],
    lessonSlugs: ["power-amplification-principle"],
    circuit: buildCircuit((b) => switchStages(b, [{ bx: 14, kind: "npn", n: "", rb: 10_000, lampPower: 1.2 }])),
  }),
  T({
    slug: "darlington-vs-npn",
    title: "تركيب دارلنغتون مقارنة بترانزستور واحد",
    category: "electronics",
    summary: "طابقان متماثلان بمقاومة قاعدة كبيرة (1 MΩ): الأول بترانزستور NPN، والثاني بتركيب دارلنغتون. أغلق K1 و K2 وقارن.",
    explanation: [
      "مع RB = 1 MΩ تيار القاعدة صغير جدًا، حوالي 11 µA. هذا يحدث مثلًا عندما يأتي التحكم من ملتقط ضعيف.",
      "مع ترانزستور واحد (β = 100): IC = β × IB، أي حوالي 1.1 mA فقط، والمصباح H1 لا يضيء.",
      "تركيب دارلنغتون ترانزستوران: باعث الأول يغذي قاعدة الثاني، فمعامل التضخيم الكلي β = β1 × β2 = 100 × 100 = 10 000، و VBE = 0.7 + 0.7 = 1.4 V.",
      "مع دارلنغتون: β × IB أكبر من 100 mA، فيتشبع الطابق ويضيء H2. هذا هو تضخيم التيار.",
      "ثمن ذلك: توتر الإشباع أكبر (VCE ≈ 0.9 V بدل 0.2 V)، لأن الترانزستور الثاني لا يتشبع كليًا. لذلك يضيء H2 أقل قليلًا من مصباح يقوده ترانزستور واحد مشبع.",
    ],
    tryThis: [
      "انقر على T1 ثم على T2 وقارن IB و IC و β في كل منهما.",
      "ما أكبر قيمة لـ RB2 تبقي T2 مشبعًا؟",
      "كم يجب أن تكون RB1 حتى يتشبع T1 أيضًا؟",
    ],
    lessonSlugs: ["darlington"],
    circuit: buildCircuit((b) =>
      switchStages(b, [
        { bx: 14, kind: "npn", n: "1", rb: 1e6, lampPower: 1.2 },
        { bx: 28, kind: "darlington", n: "2", rb: 1e6, lampPower: 1.2 },
      ]),
    ),
  }),
  T({
    slug: "mosfet-switch",
    title: "الترانزستور MOSFET بقناة N في التبديل",
    category: "electronics",
    summary: "أغلق K: توتر البوابة يفتح القناة بين D و S فيشتعل مصباح 5 W. انقر على الترانزستور لترى VGS و ID.",
    explanation: [
      "MOSFET بقناة N (تعزيز): يتحكم فيه التوتر VGS بين البوابة G والمنبع S، لا التيار. البوابة معزولة فلا يدخلها تيار.",
      "إذا كان VGS أقل من العتبة Vth (هنا 2 V) فلا قناة بين D و S: الترانزستور محصور. إذا تجاوزها تتكون القناة فيصبح كقاطعة مغلقة مقاومتها RDSon صغيرة جدًا.",
      "عند إغلاق K يعطي المجزئ RG و RGS للبوابة VGS = 12 × 100 / 110، أي حوالي 10.9 V، فيمر في المصباح حوالي 0.42 A.",
      "عند فتح K تفرغ RGS البوابة إلى 0 V فيُحصر الترانزستور. بدونها تبقى البوابة دون توتر محدد.",
    ],
    tryThis: [
      "قارن شدة المرور في RG (من أجل المجزئ فقط) بالتيار ID في المصباح.",
      "اجعل Vth = 12 V في خصائص الترانزستور: لماذا لا يشتعل المصباح؟",
      "استبدل في ذهنك MOSFET بترانزستور NPN: كم يجب أن يكون IB لإشعال المصباح نفسه؟",
    ],
    lessonSlugs: ["mosfet"],
    circuit: buildCircuit((b) => {
      const bx = 16;
      b.add("dc_source", 4, 8, { vertical: true, label: "VCC", props: { voltage: 12 } });
      b.add("switch", bx - 8, 4, { vertical: true, label: "K" });
      b.add("resistor", bx - 6, 10, { label: "RG", props: { resistance: 10_000 } });
      b.add("resistor", bx - 3, 12, { vertical: true, label: "RGS", props: { resistance: 100_000 } });
      b.add("nmos", bx, 10, { label: "T" });
      b.add("lamp", bx + 1, 4, { vertical: true, label: "H", props: { ratedVoltage: 12, ratedPower: 5 } });
      b.wire([4, 6], [4, 1], [bx + 1, 1]);
      b.wire([4, 10], [4, 14], [bx + 1, 14]);
      b.wire([bx - 8, 1], [bx - 8, 2]);
      b.wire([bx - 8, 6], [bx - 8, 10]);
      b.wire([bx - 4, 10], [bx - 2, 10]);
      b.wire([bx + 1, 1], [bx + 1, 2]);
      b.wire([bx + 1, 6], [bx + 1, 8]);
      b.wire([bx + 1, 12], [bx + 1, 14]);
    }),
  }),
  T({
    slug: "power-interface-relay",
    title: "واجهة استطاعة: مخرج منطقي ← ترانزستور ← مرحل ← مصباح",
    category: "electronics",
    summary:
      "دارة مختلطة: انقر على المدخل المنطقي COM لتغيير قيمته. عند 1 يتشبع الترانزستور، فتُجذب وشيعة المرحل KA ويُغلق تماسه فيشتعل مصباح 5 W.",
    explanation: [
      "المخرج المنطقي لا يعطي إلا حوالي 20 mA، والمصباح يحتاج 0.42 A. لذلك لا يُوصل به مباشرة: نحتاج واجهة استطاعة.",
      "عند COM = 1 (5 V): IB = (5 − 0.7) / 4.7 kΩ، أي حوالي 0.9 mA، فيتشبع الترانزستور ويمر في وشيعة المرحل حوالي 30 mA.",
      "المرحل يعزل الدارتين: الوشيعة في دارة التحكم، والتماس 13–14 في دارة الاستطاعة. عند جذب الوشيعة يُغلق التماس فيشتعل المصباح.",
      "الثنائي D على أطراف الوشيعة (ثنائي العجلة الحرة) يحمي الترانزستور من التوتر الزائد عند قطع تيار الوشيعة. الوشيعة هنا مثالية بلا تحريض، فيبقى D محصورًا في المحاكاة.",
    ],
    tryThis: [
      "انقر على الترانزستور ثم على المرحل وتابع IB و IC وشدة الوشيعة عند COM = 0 ثم COM = 1.",
      "اجعل RB = 470 kΩ: هل تكفي شدة الوشيعة لإغلاق التماس؟",
      "صِل المصباح مباشرة بالمدخل COM: ماذا يقول التحذير؟",
    ],
    lessonSlugs: ["power-amplification-principle", "automated-system-structure"],
    circuit: buildCircuit((b) => {
      // الترانزستور في (14, 10): B (12,10)، C (15,8)، E (15,12). المرحل في (18, 5): A1 (15,4)، A2 (15,6)، 13 (21,4)، 14 (21,6).
      b.add("dc_source", 2, 7, { vertical: true, label: "VCC", props: { voltage: 12 } });
      b.add("logic_input", 6, 10, { label: "COM" });
      b.add("resistor", 10, 10, { label: "RB", props: { resistance: 4700 } });
      b.add("npn", 14, 10, { label: "T" });
      b.add("relay", 18, 5, { label: "KA" });
      // ثنائي العجلة الحرة: عمودي ومُدار، K في الأعلى (جهة VCC).
      b.add("diode", 13, 5, { vertical: true, reversed: true, label: "D" });
      b.add("lamp", 21, 9, { vertical: true, label: "H", props: { ratedVoltage: 12, ratedPower: 5 } });
      b.add("ground", 8, 14);
      b.wire([2, 5], [2, 1], [21, 1]);
      b.wire([2, 9], [2, 14], [21, 14]);
      b.wire([15, 1], [15, 4]);
      b.wire([15, 6], [15, 8]);
      b.wire([13, 3], [15, 3]);
      b.wire([13, 7], [15, 7]);
      b.wire([21, 1], [21, 4]);
      b.wire([21, 6], [21, 7]);
      b.wire([21, 11], [21, 14]);
      b.wire([15, 12], [15, 14]);
    }),
  }),

  // ---------------- التيار المتناوب والتقويم ----------------
  T({
    slug: "half-wave-rectifier",
    title: "التقويم أحادي النوبة بثنائي",
    category: "ac",
    summary:
      "شغّل الدارة (بالحركة البطيئة: دور واحد في الثانية). على راسم الاهتزاز: Y1 توتر الحمولة و Y2 توتر المولد. يمرر الثنائي النوبات الموجبة فقط.",
    explanation: [
      "المولد يعطي توترًا جيبيًا u(t) = U √2 sin(2π f t). قيمته المنتجة U = 12 V، فقيمته العظمى Umax = 12 × √2 ≈ 17 V، وتواتره f = 50 Hz (الدور T = 20 ms).",
      "في النوبة الموجبة يكون الثنائي مارًّا، فتأخذ الحمولة توتر المولد. في النوبة السالبة يكون محصورًا فيبقى توتر الحمولة 0 V.",
      "القيمة المتوسطة لتوتر الحمولة: Umoy = Umax / π ≈ 5.4 V، وهي ما يقرؤه الفولطمتر VD في وضع DC. القيمة المنتجة: Ueff = Umax / 2 ≈ 8.5 V، وهي ما يقرؤه VA في وضع AC.",
      "الثنائيات هنا مثالية (عتبة 0 V)، كما في قوانين الدرس.",
    ],
    tryThis: [
      "قارن قراءة VD بـ Umax / π، وقراءة VA بـ Umax / 2. قارنها أيضًا بمقادير الراسم.",
      "اجعل عتبة الثنائي 0.7 V: كيف تتغير القيمة المتوسطة؟",
      "احسب الشدة المتوسطة في الحمولة: Imoy = Umoy / R.",
      "غيّر سرعة الزمن لترى عدة أدوار.",
    ],
    lessonSlugs: ["rectified-values"],
    circuit: buildCircuit((b) => {
      b.add("ac_source", 2, 6, { vertical: true, label: "G", props: { voltage: 12, frequency: 50 } });
      b.add("diode", 8, 4, { label: "D", props: IDEAL_DIODE });
      b.add("resistor", 14, 6, { vertical: true, label: "R", props: { resistance: 100 } });
      b.add("voltmeter", 18, 6, { vertical: true, label: "VD" });
      b.add("voltmeter", 22, 6, { vertical: true, label: "VA", props: { ac: true } });
      // الراسم: Y1 (25,4) على الحمولة، Y2 (25,6) على المولد، ⏚ (28,8) على الخط السفلي.
      b.add("oscilloscope", 28, 5, { label: "Osc" });
      b.wire([2, 4], [6, 4]);
      b.wire([10, 4], [25, 4]);
      b.wire([2, 8], [28, 8]);
      // سلك Y2 يقطع الخط العلوي دون أن يتصل به.
      b.wire([4, 4], [4, 2], [24, 2], [24, 6], [25, 6]);
    }),
  }),
  T({
    slug: "bridge-rectifier",
    title: "التقويم ثنائي النوبة بجسر غريتز",
    category: "ac",
    summary:
      "أربعة ثنائيات في جسر: تمر النوبتان في الحمولة R في الاتجاه نفسه. راقب توتر الحمولة على راسم الاهتزاز وقراءتي الفولطمترين.",
    explanation: [
      "في النوبة الموجبة يمر التيار عبر D1 ثم الحمولة ثم D4. في النوبة السالبة يمر عبر D2 ثم الحمولة ثم D3. في الحالتين يمر في الحمولة في الاتجاه نفسه.",
      "توتر الحمولة سلسلة من الأقواس الموجبة، دورها T / 2 = 10 ms.",
      "القيمة المتوسطة: Umoy = 2 Umax / π ≈ 10.8 V، ضعف التقويم أحادي النوبة. القيمة المنتجة: Ueff = Umax / √2 = 12 V، مثل المولد.",
      "الثنائيات هنا مثالية (عتبة 0 V). في الواقع يمر التيار دائمًا في ثنائيين، فيضيع حوالي 2 × 0.7 V.",
    ],
    tryThis: [
      "قارن قراءة VD بـ 2 Umax / π.",
      "انقر على كل ثنائي أثناء التشغيل: أي ثنائيين مارّان في كل نوبة؟",
      "اجعل عتبة الثنائيات 0.7 V: كم ينقص التوتر الأعظمي على الحمولة؟",
    ],
    lessonSlugs: ["rectified-values"],
    circuit: buildCircuit((b) => graetzBridge(b)),
  }),
  T({
    slug: "bridge-rectifier-filter",
    title: "التقويم ثنائي النوبة مع التنعيم بمكثفة",
    category: "ac",
    summary:
      "جسر غريتز ومكثفة تنعيم 1000 µF على الحمولة: التوتر يصبح شبه مستمر. راقب التموج على راسم الاهتزاز. هذا مبدأ تغذية مستمرة من القطاع.",
    explanation: [
      "تشحن المكثفة حتى Umax عندما يكون توتر الجسر أكبر من توترها، ثم تفرغ في الحمولة R عندما ينزل توتر الجسر. لذلك لا يرجع توتر الحمولة إلى الصفر.",
      "يبقى تموج صغير ΔU يقدَّر بـ ΔU ≈ I / (2 f C). هنا I ≈ 0.17 A و C = 1000 µF، فـ ΔU ≈ 1.7 V.",
      "كلما كبرت C أو صغرت شدة الحمولة صغر التموج، فاقترب التوتر من توتر مستمر قيمته قريبة من Umax.",
      "عند التشغيل تكون المكثفة فارغة: تحتاج بضعة أدوار حتى تستقر.",
    ],
    tryThis: [
      "اقرأ Umax و Umin على الراسم، واحسب التموج ΔU = Umax − Umin، وقارنه بـ I / (2 f C).",
      "اجعل C = 2200 µF: كم يصبح التموج؟",
      "اجعل R = 1 kΩ: لماذا يصغر التموج؟",
    ],
    lessonSlugs: ["rectified-values"],
    circuit: buildCircuit((b) => graetzBridge(b, 1000e-6)),
  }),
  T({
    slug: "transformer-principle",
    title: "المحول أحادي الطور: مبدأ التشغيل ونسبة التحويل",
    category: "ac",
    summary:
      "محول 230 V / 23 V يغذي حمولة 10 Ω. قارن قراءات V1 و V2 و A1 و A2، وافتح القاطعة K لترى التوتر في الفراغ.",
    explanation: [
      "التيار المتناوب في الأولي يولد في النواة الحديدية تدفقًا مغناطيسيًا متغيرًا، وهذا التدفق يولد في الثانوي قوة محركة كهربائية متناوبة. لذلك لا يعمل المحول بالتيار المستمر.",
      "نسبة التحويل m = U20 / U1 = N2 / N1، حيث U20 توتر الثانوي في الفراغ (K مفتوحة). هنا m = 0.1، فـ U20 = 0.1 × 230 = 23 V: المحول خافض للتوتر.",
      "في المحول المثالي: U2 / U1 = I1 / I2 = m، أي أن الاستطاعة تنتقل دون ضياع. هنا I1 أكبر قليلًا من m × I2 بسبب تيار التمغنط، و U2 أصغر قليلًا من U20 بسبب هبوط التوتر في الثانوي.",
    ],
    tryThis: [
      "افتح K واقرأ U20 على V2: تحقق من أن U20 / U1 = m.",
      "أغلق K وقارن I1 / I2 بـ m. لماذا ليسا متساويين تمامًا؟",
      "اجعل m = 0.05 في خصائص المحول: كم يصبح U20؟",
      "جرّب مولدًا مستمرًا بدل المتناوب: ماذا يقول التحذير؟",
    ],
    lessonSlugs: ["transformer-principle"],
    circuit: buildCircuit((b) => transformerBench(b, { u1: 230, secondary: "load", wattmeters: false, load: 10 })),
  }),
  T({
    slug: "transformer-no-load-test",
    title: "اختبار المحول في الفراغ",
    category: "ac",
    summary: "الثانوي مفتوح (في الفراغ)، والأولي تحت توتره الاسمي 230 V. الواطمتر W1 يقيس الضياعات الحديدية.",
    explanation: [
      "في الفراغ لا يمر تيار في الثانوي (I2 = 0)، فلا ضياعات بمفعول جول في الثانوي. في الأولي يمر تيار صغير I10 يمغنط النواة.",
      "يعطي هذا الاختبار نسبة التحويل m = U20 / U1.",
      "الاستطاعة التي يقيسها الواطمتر في الفراغ P10 تساوي تقريبًا الضياعات الحديدية Pfer (ضياعات التيارات الإعصارية والتخلف المغناطيسي في النواة). هنا Pfer = U1² / Rf = 230² / 20 kΩ، أي حوالي 2.6 W.",
      "الضياعات الحديدية تتعلق بالتوتر U1 والتواتر، لا بالحمولة: تبقى نفسها في الاستعمال العادي.",
    ],
    tryThis: [
      "احسب m = U20 / U1 من قراءتي V1 و V2.",
      "قارن P10 بقراءة W1 وبـ U1² / Rf.",
      "احسب معامل الاستطاعة في الفراغ cos φ10 = P10 / (U1 × I10). لماذا هو صغير؟",
    ],
    lessonSlugs: ["transformer-tests"],
    circuit: buildCircuit((b) => transformerBench(b, { u1: 230, secondary: "open", wattmeters: true })),
  }),
  T({
    slug: "transformer-short-circuit-test",
    title: "اختبار المحول في القصر (تحت توتر منخفض)",
    category: "ac",
    summary:
      "الثانوي مقصور بالأمبيرمتر A2، والأولي تحت توتر منخفض U1cc = 20 V فقط حتى يمر في الثانوي تقريبًا تياره الاسمي. W1 يقيس الضياعات بمفعول جول.",
    explanation: [
      "لا يُقصر الثانوي أبدًا تحت التوتر الاسمي: يصبح التيار كبيرًا جدًا. نخفض U1 حتى يبلغ I2cc التيار الاسمي (هنا حوالي 5.5 A).",
      "بتوتر منخفض تصبح الضياعات الحديدية مهملة (هنا 20² / 20 kΩ = 0.02 W). فالاستطاعة P1cc التي يقيسها الواطمتر تساوي تقريبًا الضياعات بمفعول جول PJ = Rs × I2cc².",
      "من هذا الاختبار نحسب عناصر نموذج كاب المرجعة إلى الثانوي: Rs = P1cc / I2cc²، و Zs = m × U1cc / I2cc، و Xs = √(Zs² − Rs²).",
    ],
    tryThis: [
      "احسب Rs و Zs و Xs من قراءات W1 و A2 و V1، وقارنها بخصائص المحول (Rs = 0.2 Ω و Xs = 0.3 Ω).",
      "اجعل U1cc = 40 V: كيف تتغير P1cc؟ (التيار يتضاعف فتتضاعف الضياعات أربع مرات).",
    ],
    lessonSlugs: ["transformer-tests"],
    circuit: buildCircuit((b) => transformerBench(b, { u1: 20, secondary: "short", wattmeters: true })),
  }),
  T({
    slug: "transformer-load-efficiency",
    title: "المحول في الحمولة: هبوط التوتر والمردود",
    category: "ac",
    summary:
      "المحول يغذي حمولة مقاومية RL = 4 Ω (تقريبًا تياره الاسمي). W1 و W2 يقيسان الاستطاعتين، فالمردود η = P2 / P1. افتح K لتقيس U20.",
    explanation: [
      "في الحمولة يكون U2 أصغر من U20: هبوط التوتر ΔU = U20 − U2 يسببه Rs و Xs. العلاقة التقريبية: ΔU ≈ Rs × I2 × cos φ2 + Xs × I2 × sin φ2. مع حمولة مقاومية cos φ2 = 1 فـ ΔU ≈ Rs × I2.",
      "حصيلة الاستطاعات: P1 = P2 + Pfer + PJ، حيث Pfer الضياعات الحديدية (من اختبار الفراغ) و PJ = Rs × I2² الضياعات بمفعول جول (من اختبار القصر).",
      "المردود η = P2 / P1 = P2 / (P2 + Pfer + PJ). هنا حوالي 93 %.",
      "يكون المردود أعظميًا عندما تتساوى الضياعات بمفعول جول والضياعات الحديدية.",
    ],
    tryThis: [
      "احسب ΔU = U20 − U2 (افتح K لتقرأ U20)، وقارنه بالعلاقة التقريبية.",
      "تحقق من حصيلة الاستطاعات P1 = P2 + Pfer + Rs × I2².",
      "غيّر RL (2 Ω، 8 Ω، 16 Ω) وسجل المردود في كل مرة: متى يكون أعظميًا؟",
    ],
    lessonSlugs: ["transformer-efficiency"],
    circuit: buildCircuit((b) => transformerBench(b, { u1: 230, secondary: "load", wattmeters: true })),
  }),
  T({
    slug: "thyristor-rectifier",
    title: "التقويم المتحكم أحادي النوبة بثايرستور",
    category: "ac",
    summary:
      "مولد نبضات القدح CG يقدح الثايرستور عند الزاوية α = 60° من كل دور. غيّر α في خصائص CG أثناء التشغيل وراقب القيمة المتوسطة وشكل التوتر على الراسم.",
    explanation: [
      "الثايرستور ثنائي متحكم فيه: لا يصبح مارًّا إلا إذا كان التوتر بين A و K موجبًا ووصل إلى زناده G تيار كافٍ (نبضة قدح).",
      "بعد القدح يبقى مارًّا دون نبضة حتى ينزل تياره إلى الصفر، أي عند نهاية النوبة الموجبة (الإطفاء الطبيعي). في النوبة السالبة يبقى محصورًا.",
      "زاوية القدح α تؤخر بداية المرور: تأخذ الحمولة جزءًا فقط من النوبة الموجبة، من α إلى 180°. هذا هو التقويم المتحكم.",
      "القيمة المتوسطة: Umoy = Umax (1 + cos α) / (2π). عند α = 0 نجد Umax / π (مثل الثنائي)، وعند α = 180° نجد 0. هنا α = 60° فـ Umoy ≈ 4.05 V.",
      "الثايرستور هنا مثالي (VT = 0 V)، كما في قوانين الدرس.",
    ],
    tryThis: [
      "غيّر α (0°، 60°، 90°، 120°) وسجل قراءة VD في كل مرة، ثم قارنها بالقانون.",
      "احذف مولد النبضات: لماذا يبقى الثايرستور محصورًا رغم أن VAK > 0 في النوبة الموجبة؟",
      "انقر على الثايرستور أثناء المرور: ما قيمة تيار الزناد؟",
    ],
    lessonSlugs: ["thyristor", "controlled-rectifiers"],
    circuit: buildCircuit((b) => {
      // Th في (7,1): A (5,1)، K (9,1)، G (8,3). CG في (10,5): G (8,5) إلى الزناد، K (12,5) إلى المهبط.
      b.add("ac_source", 0, 5, { vertical: true, label: "G", props: { voltage: 12, frequency: 50 } });
      b.add("thyristor", 7, 1, { label: "Th", props: IDEAL_THYRISTOR });
      b.add("gate_driver", 10, 5, { label: "CG", props: { alpha: 60 } });
      b.add("resistor", 15, 5, { vertical: true, label: "R", props: { resistance: 100 } });
      b.add("voltmeter", 19, 5, { vertical: true, label: "VD" });
      // الراسم: Y1 (22,4) على الحمولة، ⏚ (25,8).
      b.add("oscilloscope", 25, 5, { label: "Osc" });
      b.wire([0, 3], [0, 1], [5, 1]);
      b.wire([9, 1], [22, 1], [22, 4]);
      b.wire([15, 1], [15, 3]);
      b.wire([19, 1], [19, 3]);
      b.wire([8, 5], [8, 3]);
      b.wire([12, 5], [12, 1]);
      b.wire([25, 8], [25, 9], [0, 9], [0, 7]);
      b.wire([15, 7], [15, 9]);
      b.wire([19, 7], [19, 9]);
    }),
  }),
  T({
    slug: "mixed-bridge-rectifier",
    title: "التقويم المتحكم ثنائي النوبة بجسر مختلط",
    category: "ac",
    summary:
      "جسر مختلط: ثايرستوران Th1 و Th2 (مهبط مشترك) وثنائيان D3 و D4. كل ثايرستور يُقدح في نوبته عند α = 60°. قارن القيمة المتوسطة بالتقويم أحادي النوبة.",
    explanation: [
      "في النوبة الموجبة يمر التيار عبر Th1 (بعد قدحه) ثم الحمولة ثم D4. في النوبة السالبة يمر عبر Th2 ثم الحمولة ثم D3.",
      "مولدا النبضات يرسلان نبضة عند α وعند α + 180°. لا يقدح إلا الثايرستور الذي توتره VAK موجب في تلك اللحظة.",
      "القيمة المتوسطة: Umoy = Umax (1 + cos α) / π، أي ضعف التقويم أحادي النوبة. هنا α = 60° فـ Umoy ≈ 8.1 V.",
      "العناصر هنا مثالية (عتبة 0 V).",
    ],
    tryThis: [
      "غيّر α في المولدين معًا وتحقق من القانون.",
      "عند α = 0 يصبح الجسر المختلط مثل جسر غريتز: قارن بـ 2 Umax / π.",
      "انقر على كل عنصر أثناء التشغيل: من يمر في كل نوبة؟",
    ],
    lessonSlugs: ["controlled-rectifiers", "rectified-values"],
    circuit: buildCircuit((b) => {
      // P = العمود x = 6 من 4 إلى 8، N = العمود x = 6 من 12 إلى 16. S+ = العمود x = 16 (مهبطا الثايرستورين)،
      // S− = العمود x = 12 (مصعدا الثنائيين). الحمولة R والمقياس VD بين العمودين، مُدارة لتقرأ موجبًا.
      b.add("ac_source", 0, 10, { vertical: true, label: "G", props: { voltage: 12, frequency: 50 } });
      b.add("thyristor", 8, 4, { label: "Th1", props: IDEAL_THYRISTOR });
      b.add("thyristor", 8, 16, { label: "Th2", props: IDEAL_THYRISTOR });
      b.add("diode", 8, 8, { reversed: true, label: "D3", props: IDEAL_DIODE });
      b.add("diode", 8, 12, { reversed: true, label: "D4", props: IDEAL_DIODE });
      b.add("gate_driver", 13, 6, { label: "CG1", props: { alpha: 60, both: true } });
      b.add("gate_driver", 13, 18, { label: "CG2", props: { alpha: 60, both: true } });
      b.add("resistor", 14, 9, { reversed: true, label: "R", props: { resistance: 100 } });
      b.add("voltmeter", 14, 12, { reversed: true, label: "VD" });
      b.wire([0, 8], [6, 8]);
      b.wire([0, 12], [6, 12]);
      b.wire([6, 4], [6, 8]);
      b.wire([6, 12], [6, 16]);
      b.wire([10, 4], [16, 4], [16, 16], [10, 16]);
      b.wire([10, 8], [12, 8], [12, 14]);
      b.wire([10, 12], [12, 12]);
      b.wire([9, 6], [11, 6]);
      b.wire([15, 6], [16, 6]);
      b.wire([9, 18], [11, 18]);
      b.wire([15, 18], [16, 18], [16, 16]);
    }),
  }),
  T({
    slug: "triac-dimmer",
    title: "مغيّر توتر بالترياك (التحكم في إضاءة مصباح)",
    category: "ac",
    summary:
      "الترياك يقطع جزءًا من كل نوبة، موجبة وسالبة. غيّر زاوية القدح α في CG: كلما كبرت α قلت القيمة المنتجة وخفتت إضاءة المصباح.",
    explanation: [
      "الترياك يعمل مثل ثايرستورين متعاكسين بزناد واحد: يقدح في النوبتين، فيمر التيار في الحمولة في الاتجاهين. يبقى التيار متناوبًا، لكن جزءًا من كل نوبة مقطوع.",
      "مولد النبضات يقدحه عند α وعند α + 180°، ويُطفأ طبيعيًا عند كل مرور للتيار بالصفر.",
      "القيمة المنتجة للتوتر على الحمولة: Ueff = U √(1 − α/π + sin 2α / 2π)، حيث α بالراديان. عند α = 90°: Ueff = U / √2، أي حوالي 163 V، والاستطاعة نصف الاستطاعة الاسمية (50 W).",
      "هذا هو مبدأ مغيّر الإضاءة ومغيّر سرعة بعض المحركات. الترياك هنا مثالي (VT = 0 V).",
    ],
    tryThis: [
      "غيّر α (30°، 90°، 135°) وقارن قراءة VA بالقانون.",
      "انقر على الترياك أثناء التشغيل: في أي اتجاه يمر في كل نوبة؟",
      "اجعل مولد النبضات «النوبة الموجبة فقط»: ماذا يحدث للنوبات السالبة؟",
    ],
    lessonSlugs: ["triac"],
    circuit: buildCircuit((b) => {
      // TR في (7,1): A1 (5,1)، A2 (9,1)، G (6,3). CG مُدار في (4,5): G (6,5) إلى الزناد، K (2,5) إلى A1.
      b.add("ac_source", 0, 5, { vertical: true, label: "G", props: { voltage: 230, frequency: 50 } });
      b.add("triac", 7, 1, { label: "TR", props: IDEAL_THYRISTOR });
      b.add("gate_driver", 4, 5, { reversed: true, label: "CG", props: { alpha: 90, both: true } });
      b.add("lamp", 13, 5, { vertical: true, label: "H", props: { ratedVoltage: 230, ratedPower: 100 } });
      b.add("voltmeter", 17, 5, { vertical: true, label: "VA", props: { ac: true } });
      // الراسم: Y1 (21,3) على المصباح، ⏚ (24,7).
      b.add("oscilloscope", 24, 4, { label: "Osc" });
      b.wire([0, 3], [0, 1], [5, 1]);
      b.wire([6, 5], [6, 3]);
      b.wire([2, 5], [2, 1]);
      b.wire([9, 1], [21, 1], [21, 3]);
      b.wire([13, 1], [13, 3]);
      b.wire([17, 1], [17, 3]);
      b.wire([24, 7], [24, 9], [0, 9], [0, 7]);
      b.wire([13, 7], [13, 9]);
      b.wire([17, 7], [17, 9]);
    }),
  }),
  T({
    slug: "optotriac-interface",
    title: "التحكم في حمولة 230 V بالترياك الضوئي",
    category: "ac",
    summary:
      "دارة مختلطة: انقر على المدخل المنطقي COM. عند 1 يضيء الثنائي الضوئي داخل الترياك الضوئي فيقدح ترياكه، ويشتعل مصباح 230 V. الدارتان معزولتان كهربائيًا.",
    explanation: [
      "الترياك الضوئي يجمع في علبة واحدة ثنائيًا ضوئيًا وترياكًا حساسًا للضوء، دون أي اتصال كهربائي بينهما. ينتقل الأمر بالضوء.",
      "المخرج المنطقي (5 V) يغذي الثنائي الضوئي عبر مقاومة 330 Ω: IF = (5 − 1.2) / 330، أي حوالي 11.5 mA، أكبر من شدة القدح IFT = 10 mA.",
      "ما دام الثنائي مضيئًا يُقدح الترياك في كل نوبة، فيأخذ المصباح كل التوتر. عند COM = 0 يُطفأ الترياك عند أول مرور للتيار بالصفر.",
      "العزل يحمي الدارة المنطقية (والطالب) من توتر القطاع 230 V. هذا مبدأ واجهات الاستطاعة في الأنظمة الآلية.",
    ],
    tryThis: [
      "انقر على الترياك الضوئي: قارن شدة الثنائي IF بشدة القدح IFT.",
      "اجعل المقاومة 1 kΩ: هل يُقدح الترياك؟ احسب IF.",
      "قارن هذه الدارة بواجهة المرحل في فئة الثنائيات والترانزستورات.",
    ],
    lessonSlugs: ["triac"],
    circuit: buildCircuit((b) => {
      // U في (14,3): A (11,2)، K (11,4)، A1 (17,2)، A2 (17,4).
      b.add("logic_input", 2, 2, { label: "COM" });
      b.add("resistor", 6, 2, { label: "R", props: { resistance: 330 } });
      b.add("optotriac", 14, 3, { label: "U", props: IDEAL_THYRISTOR });
      b.add("ground", 11, 6);
      b.add("ac_source", 26, 4, { vertical: true, label: "G", props: { voltage: 230, frequency: 50 } });
      b.add("lamp", 19, 6, { vertical: true, label: "H", props: { ratedVoltage: 230, ratedPower: 60 } });
      b.add("voltmeter", 23, 6, { vertical: true, label: "VA", props: { ac: true } });
      b.wire([8, 2], [11, 2]);
      b.wire([11, 4], [11, 6]);
      b.wire([17, 2], [26, 2]);
      b.wire([17, 4], [23, 4]);
      b.wire([19, 8], [26, 8], [26, 6]);
    }),
  }),
  T({
    slug: "three-phase-voltages",
    title: "التيار ثلاثي الأطوار: التوترات البسيطة والمركبة",
    category: "three-phase",
    summary:
      "شبكة 230 V / 400 V. الفولطمترات V1 و V2 و V3 تقيس التوترات البسيطة (بين كل طور والحيادي)، و U12 توترًا مركبًا (بين طورين). راقب الإزاحة بين الإشارات على الراسم والمنحنيات.",
    explanation: [
      "المولد ثلاثي الأطوار ينتج ثلاثة توترات جيبية لها القيمة المنتجة نفسها والتواتر نفسه، متأخرة عن بعضها بثلث دور: 120°، أي T / 3 = 6.67 ms. هذا هو الترتيب المباشر 1، 2، 3.",
      "التوتر البسيط V: بين طور والحيادي N، هنا V = 230 V.",
      "التوتر المركب U: بين طورين، هنا U = √3 × V = 400 V تقريبًا. لذلك نكتب الشبكة 230 V / 400 V.",
      "مجموع التوترات البسيطة الثلاثة معدوم في كل لحظة: v1 + v2 + v3 = 0.",
    ],
    tryThis: [
      "قارن قراءة U12 بـ √3 × V1.",
      "على الراسم: قِس التأخر بين Y1 (v1) و Y2 (v2). كم تدريجة يمثل 120°؟",
      "أوقف الزمن مؤقتًا في لحظة ما واجمع القيم اللحظية للتوترات الثلاثة في المنحنيات.",
    ],
    lessonSlugs: ["three-phase-production"],
    circuit: buildCircuit((b) => {
      threePhaseSource(b);
      const ac = { ac: true };
      b.add("voltmeter", 12, 13, { vertical: true, label: "V1", props: ac });
      b.add("voltmeter", 16, 13, { vertical: true, label: "V2", props: ac });
      b.add("voltmeter", 20, 13, { vertical: true, label: "V3", props: ac });
      b.add("voltmeter", 26, 13, { vertical: true, label: "U12", props: ac });
      // الراسم: Y1 (31,13) على L1، Y2 (31,15) على L2، ⏚ (34,17) على الحيادي.
      b.add("oscilloscope", 34, 14, { label: "Osc" });
      b.wire([5, 3], [30, 3]);
      b.wire([5, 5], [29, 5]);
      b.wire([5, 7], [20, 7]);
      b.wire([5, 9], [5, 19], [34, 19]);
      // نزلات من الخطوط إلى الأجهزة (تقطع الخطوط الأخرى دون أن تتصل بها).
      b.wire([12, 3], [12, 11]);
      b.wire([16, 5], [16, 11]);
      b.wire([20, 7], [20, 11]);
      b.wire([26, 3], [26, 11]);
      b.wire([26, 15], [28, 15], [28, 5]);
      b.wire([12, 15], [12, 19]);
      b.wire([16, 15], [16, 19]);
      b.wire([20, 15], [20, 19]);
      b.wire([30, 3], [30, 13], [31, 13]);
      b.wire([29, 5], [29, 15], [31, 15]);
      b.wire([34, 17], [34, 19]);
    }),
  }),
  T({
    slug: "fresnel-voltages",
    title: "تمثيل فرينل للتوترات البسيطة والمركبة",
    category: "three-phase",
    summary:
      "ستة فولطمترات على شبكة 230 V / 400 V: V1 و V2 و V3 للتوترات البسيطة، و U12 و U23 و U31 للتوترات المركبة. شغّل الدارة وافتح لوحة «تمثيل فرينل» لترى أشعتها.",
    explanation: [
      "نمثّل كل مقدار جيبي x = X √2 sin(ωt + φ) بشعاع طوله القيمة المنتجة X وزاويته الطور φ. الأشعة تدور كلها بالسرعة ω، فنرسمها في لحظة واحدة (t = 0).",
      "التوترات البسيطة V1 و V2 و V3: ثلاثة أشعة طولها 230 V، بين كل شعاعين 120°. V2 متأخر عن V1 بـ 120°، و V3 متأخر عن V2 بـ 120°.",
      "التوتر المركب هو فرق شعاعين: U12 = V1 − V2. طوله √3 × V = 400 V تقريبًا، وهو متقدم عن V1 بـ 30°. كذلك U23 = V2 − V3 و U31 = V3 − V1.",
      "مجموع الأشعة البسيطة معدوم: V1 + V2 + V3 = 0، وكذلك U12 + U23 + U31 = 0 (تشكل مثلثًا مغلقًا).",
    ],
    tryThis: [
      "في لوحة فرينل: اقرأ الزاوية بين V1 و V2، ثم بين V1 و U12.",
      "ارسم على ورقة V1 − V2 بطريقة متوازي الأضلاع، وقارن طوله واتجاهه بشعاع U12.",
      "اختر U12 مرجعًا للأطوار: ما زاوية U23 و U31؟",
    ],
    lessonSlugs: ["fresnel"],
    circuit: buildCircuit((b) => {
      threePhaseSource(b);
      const ac = { ac: true };
      for (const [label, x] of [["V1", 12], ["V2", 16], ["V3", 20], ["U12", 26], ["U23", 32], ["U31", 38]] as const) {
        b.add("voltmeter", x, 13, { vertical: true, label, props: ac });
      }
      b.wire([5, 3], [40, 3]);
      b.wire([5, 5], [32, 5]);
      b.wire([5, 7], [38, 7]);
      b.wire([5, 9], [5, 19], [20, 19]);
      // نزلات من الخطوط إلى الطرف + لكل فولطمتر (تقطع الخطوط الأخرى دون أن تتصل بها).
      b.wire([12, 3], [12, 11]);
      b.wire([16, 5], [16, 11]);
      b.wire([20, 7], [20, 11]);
      b.wire([26, 3], [26, 11]);
      b.wire([32, 5], [32, 11]);
      b.wire([38, 7], [38, 11]);
      // الطرف − : الحيادي للبسيطة، والطور التالي للمركبة.
      for (const x of [12, 16, 20]) b.wire([x, 15], [x, 19]);
      b.wire([26, 15], [28, 15], [28, 5]);
      b.wire([32, 15], [34, 15], [34, 7]);
      b.wire([38, 15], [40, 15], [40, 3]);
    }),
  }),
  T({
    slug: "star-balanced",
    title: "الإقران النجمي: حمولة متوازنة",
    category: "three-phase",
    summary:
      "ثلاث مقاومات متساوية (100 Ω) مقرونة على النجمة: طرف من كل مقاومة على طور، والأطراف الأخرى في نقطة مشتركة موصولة بالحيادي. قارن تيار الخط بتيار الطور، وانظر إلى تيار الحيادي.",
    explanation: [
      "في الإقران النجمي يأخذ كل عنصر (طور الحمولة) التوتر البسيط V = 230 V.",
      "تيار الخط I (الأمبيرمترات A1 و A2 و A3) هو نفسه تيار الطور J الذي يمر في العنصر: I = J = V / R = 2.3 A.",
      "تيار الحيادي I_N = i1 + i2 + i3. في الحمولة المتوازنة تتساوى الشدات وتتأخر عن بعضها بـ 120°، فمجموعها معدوم: الحيادي لا يحمل تيارًا.",
    ],
    tryThis: [
      "تحقق من I = J = V / R، ومن أن VR1 يقرأ V = 230 V.",
      "لماذا يقرأ AN صفرًا تقريبًا؟",
      "غيّر R1 إلى 50 Ω: ماذا يحدث لتيار الحيادي؟ (انظر أيضًا قالب الحمولة غير المتوازنة.)",
    ],
    lessonSlugs: ["star-coupling"],
    circuit: buildCircuit((b) => starLoad(b, [100, 100, 100], false)),
  }),
  T({
    slug: "star-unbalanced",
    title: "الإقران النجمي: حمولة غير متوازنة ودور الحيادي",
    category: "three-phase",
    summary:
      "ثلاث مقاومات مختلفة (100 Ω و 200 Ω و 400 Ω) على النجمة. مع الحيادي (KN مغلقة) يأخذ كل عنصر 230 V. افتح KN: تختل التوترات على العناصر.",
    explanation: [
      "مع الحيادي يفرض الشبكة على كل عنصر التوتر البسيط V = 230 V مهما كانت قيمته، فيعمل كل عنصر مستقلًا. يحمل الحيادي الفرق: I_N = i1 + i2 + i3 ≠ 0.",
      "دون الحيادي يجب أن يكون i1 + i2 + i3 = 0، فتنزاح النقطة المشتركة عن الحيادي: يأخذ العنصر الأضعف مقاومة توترًا أقل، والأكبر مقاومة توترًا أكبر، وقد يتجاوز 230 V.",
      "لذلك لا يُقطع الحيادي أبدًا في شبكة التوزيع، لأن الحمولات المنزلية غير متوازنة.",
    ],
    tryThis: [
      "اقرأ AN ثم افتح KN: ماذا تقرأ VR1 (على R1 = 100 Ω)؟",
      "مع KN مفتوحة: أي عنصر يأخذ أكبر توتر؟ هل يتجاوز 230 V؟",
      "اجعل المقاومات الثلاث متساوية ثم افتح KN: لماذا لا يتغير شيء؟",
    ],
    lessonSlugs: ["star-coupling"],
    circuit: buildCircuit((b) => starLoad(b, [100, 200, 400], true)),
  }),
  T({
    slug: "delta-balanced",
    title: "الإقران المثلثي: تيار الخط وتيار الطور",
    category: "three-phase",
    summary:
      "ثلاث مقاومات (300 Ω) مقرونة على المثلث: كل مقاومة بين طورين. الأمبيرمترات J12 و J23 و J31 تقيس تيارات الأطوار، و A1 و A2 و A3 تيارات الخطوط.",
    explanation: [
      "في الإقران المثلثي يأخذ كل عنصر التوتر المركب U = 400 V، ولا يُستعمل الحيادي.",
      "تيار الطور J = U / R = 400 / 300، أي حوالي 1.33 A.",
      "تيار الخط هو الفرق الشعاعي بين تيارَي طورين، مثل i1 = j12 − j31. في الحمولة المتوازنة: I = √3 × J، أي حوالي 2.31 A.",
      "قارن بالإقران النجمي للمقاومات نفسها: في النجمي يأخذ كل عنصر 230 V فقط، فتكون الاستطاعة ثلث استطاعة المثلثي.",
    ],
    tryThis: [
      "تحقق من I = √3 × J بقراءات الأمبيرمترات.",
      "احسب الاستطاعة الكلية 3 × U × J وقارنها بـ 3 × U² / R.",
      "اجعل R12 = 150 Ω: هل تبقى تيارات الخطوط متساوية؟",
    ],
    lessonSlugs: ["delta-coupling"],
    circuit: buildCircuit((b) => {
      threePhaseSource(b);
      lineAmmeters(b);
      const ac = { ac: true };
      b.add("ammeter", 18, 11, { label: "J12", props: ac });
      b.add("resistor", 22, 11, { label: "R12", props: { resistance: 300 } });
      b.add("ammeter", 26, 11, { label: "J23", props: ac });
      b.add("resistor", 30, 11, { label: "R23", props: { resistance: 300 } });
      b.add("ammeter", 20, 15, { label: "J31", props: ac });
      b.add("resistor", 28, 15, { label: "R31", props: { resistance: 300 } });
      b.wire([11, 3], [16, 3]);
      b.wire([11, 5], [24, 5]);
      b.wire([11, 7], [32, 7]);
      // نزلات الأطوار (تقطع الخطوط الأخرى دون أن تتصل بها)، ثم أضلاع المثلث.
      b.wire([16, 3], [16, 15], [18, 15]);
      b.wire([24, 5], [24, 11]);
      b.wire([32, 7], [32, 15], [30, 15]);
      b.wire([22, 15], [26, 15]);
    }),
  }),
  T({
    slug: "three-phase-power",
    title: "الاستطاعات في ثلاثي الأطوار: P و Q و S",
    category: "three-phase",
    summary:
      "حمولة نجمية متوازنة (R = 40 Ω و Lω = 30 Ω في كل طور) تمثل محركًا. الواطمتر W1 يقيس استطاعة طور واحد، و A1 تيار الخط، و U12 التوتر المركب. احسب P و Q و S للحمولة كلها.",
    explanation: [
      "ممانعة كل طور Z = √(R² + (Lω)²) = 50 Ω، و cos φ = R / Z = 0.8، فالشدة متأخرة عن التوتر البسيط بـ φ = 36.9°.",
      "في النجمي: I = V / Z = 230 / 50 = 4.6 A. الواطمتر W1 (وشيعته الفولطمترية بين L1 والحيادي) يقيس استطاعة طور واحد: P1 = V I cos φ = 846 W تقريبًا.",
      "الحمولة متوازنة فالاستطاعة الفعالة الكلية P = 3 P1 = √3 U I cos φ = 2.54 kW تقريبًا.",
      "الاستطاعة الارتكاسية Q = √3 U I sin φ = 1.9 kvar تقريبًا، والظاهرية S = √3 U I = 3.17 kVA تقريبًا، و S² = P² + Q².",
      "هذه العلاقات صالحة في الإقرانين النجمي والمثلثي، بشرط استعمال U و I للخط.",
    ],
    tryThis: [
      "اختر W1 واقرأ P و φ و Q لطور واحد، ثم اضربها في 3.",
      "تحقق من P = √3 U I cos φ بقراءات U12 و A1.",
      "في لوحة فرينل: ما الزاوية بين V1 و A1؟ قارنها بـ φ في W1.",
      "غيّر L1 و L2 و L3 إلى 0.191 H (Lω = 60 Ω): ماذا يحدث لـ cos φ و Q؟",
    ],
    lessonSlugs: ["three-phase-power"],
    circuit: buildCircuit((b) => powerBench(b, { neutral: true, method: "one" })),
  }),
  T({
    slug: "two-wattmeter",
    title: "طريقة الواطمترين",
    category: "three-phase",
    summary:
      "الحمولة نفسها (R = 40 Ω و Lω = 30 Ω على النجمة) دون حيادي. W1 على الخط 1 (وشيعته الفولطمترية بين L1 و L3)، و W2 على الخط 2 (بين L2 و L3). من قراءتيهما نحسب P و Q.",
    explanation: [
      "طريقة الواطمترين تقيس الاستطاعة في شبكة بثلاثة أسلاك دون حيادي، والحمولة نجمية أو مثلثية.",
      "الاستطاعة الفعالة: P = P1 + P2، هنا حوالي 1.82 kW + 0.72 kW = 2.54 kW.",
      "في الحمولة المتوازنة: Q = √3 (P1 − P2) = 1.9 kvar تقريبًا، ومنها tan φ = Q / P و cos φ = 0.8.",
      "P1 = U I cos(φ − 30°) و P2 = U I cos(φ + 30°). إذا تجاوزت φ القيمة 60° تصبح قراءة P2 سالبة.",
    ],
    tryThis: [
      "احسب P1 + P2 وقارنها بـ √3 U I cos φ.",
      "احسب √3 (P1 − P2) ثم cos φ.",
      "اجعل L1 و L2 و L3 = 0 (حمولة مقاومية): لماذا يصبح P1 = P2؟",
      "اجعل L1 و L2 و L3 = 0.3 H: ما إشارة P2؟",
    ],
    lessonSlugs: ["two-wattmeter"],
    circuit: buildCircuit((b) => powerBench(b, { neutral: false, method: "two" })),
  }),
  T({
    slug: "power-factor-correction",
    title: "تحسين معامل الاستطاعة بمكثفات على المثلث",
    category: "three-phase",
    summary:
      "الحمولة نفسها (cos φ = 0.8)، مع ثلاث مكثفات 7.2 µF مقرونة على المثلث لرفع معامل الاستطاعة إلى 0.95. قارن P و Q وتيار الخط بقالب «طريقة الواطمترين».",
    explanation: [
      "المكثفات تقدم استطاعة ارتكاسية سالبة Q_C = −3 U² C ω، فتعوض جزءًا من استطاعة الحمولة الحثية. الاستطاعة الفعالة P لا تتغير.",
      "لرفع cos φ إلى cos φ′ نحتاج Q_C = P (tan φ − tan φ′)، ومنها سعة كل مكثفة على المثلث: C = P (tan φ − tan φ′) / (3 U² ω).",
      "هنا P = 2.54 kW و tan φ = 0.75 و tan φ′ = 0.33 (cos φ′ = 0.95)، فـ C = 7.2 µF تقريبًا.",
      "تيار الخط ينخفض من 4.6 A إلى حوالي 3.9 A، فتنقص ضياعات الخطوط بمفعول جول ويخف تحميل الشبكة.",
      "على النجمة نحتاج سعة أكبر بثلاث مرات، لأن كل مكثفة تأخذ التوتر البسيط V = U / √3 فقط.",
    ],
    tryThis: [
      "تحقق من أن P1 + P2 لم يتغير، واحسب Q′ = √3 (P1 − P2) ثم cos φ′.",
      "قارن قراءة A1 بقراءتها في قالب «طريقة الواطمترين».",
      "احسب السعة اللازمة لـ cos φ′ = 1 وجربها.",
      "ماذا يحدث إذا جعلت السعة كبيرة جدًا (مثلًا 30 µF)؟",
    ],
    lessonSlugs: ["two-wattmeter"],
    circuit: buildCircuit((b) => powerBench(b, { neutral: false, method: "two", bank: 7.2e-6 })),
  }),
  T({
    slug: "register-d-flipflops",
    title: "سجل إزاحة بأربعة قلابات D",
    category: "sequential-logic",
    summary: "أربعة قلابات D بساعة مشتركة: المعلومة تنتقل خانة عند كل جبهة.",
    explanation: [
      "كل القلابات تأخذ الساعة نفسها، ومدخل كل قلاب هو مخرج القلاب الذي قبله. عند كل جبهة صاعدة تنتقل البتات خانة نحو اليمين، ويدخل البت الجديد من المدخل E.",
      "بعد أربع جبهات تكون البتات الأربع قد دخلت: هذا تحويل تسلسلي ← تفرعي.",
    ],
    tryThis: ["أدخل التتابع 1، 0، 1، 1 (غيّر E قبل كل جبهة) ثم اقرأ Q1..Q4.", "أوقف الساعة مؤقتًا واستعمل زر «خطوة»."],
    lessonSlugs: ["registers-d"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 7, 9, { label: "E", props: { high: true } });
      b.add("clock", 7, 11, { label: "H", props: { frequency: 0.5 } });
      b.add("d_flipflop", 12, 10, { label: "B1" });
      b.add("d_flipflop", 22, 10, { label: "B2" });
      b.add("d_flipflop", 32, 10, { label: "B3" });
      b.add("d_flipflop", 42, 10, { label: "B4" });
      b.wire([15, 9], [19, 9]);
      b.wire([25, 9], [29, 9]);
      b.wire([35, 9], [39, 9]);
      b.wire([9, 11], [9, 14], [39, 14]);
      b.wire([19, 14], [19, 11]);
      b.wire([29, 14], [29, 11]);
      b.wire([39, 14], [39, 11]);
      b.wire([17, 9], [17, 6]);
      b.wire([27, 9], [27, 6]);
      b.wire([37, 9], [37, 6]);
      b.add("logic_probe", 19, 6, { label: "Q1" });
      b.add("logic_probe", 29, 6, { label: "Q2" });
      b.add("logic_probe", 39, 6, { label: "Q3" });
      b.add("logic_probe", 47, 9, { label: "Q4" });
    }),
  }),
  T({
    slug: "shift-register",
    title: "سجل الإزاحة (علبة جاهزة)",
    category: "sequential-logic",
    summary: "سجل إزاحة 4 بت كعلبة واحدة، مثل الدارات المندمجة للسجلات.",
    explanation: [
      "يعمل مثل أربعة قلابات D متتالية: عند كل جبهة صاعدة للساعة يدخل D إلى Q0 وتنزاح البتات Q0 ← Q1 ← Q2 ← Q3.",
      "الدارة المندمجة 74198 سجل أكبر (8 بتات) وفيها أنماط إضافية (إزاحة لليمين ولليسار، تحميل تفرعي).",
    ],
    tryThis: ["أدخل 1 لجبهة واحدة ثم 0: تابع البت وهو ينتقل.", "كم جبهة يلزم لملء السجل بأربعة 1؟"],
    lessonSlugs: ["register-74198"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 7, { label: "D" });
      b.add("clock", 9, 9, { label: "H", props: { frequency: 0.5 } });
      b.add("shift_register4", 14, 8, { label: "RG" });
      b.add("logic_probe", 19, 5, { label: "Q0" });
      b.add("logic_probe", 19, 7, { label: "Q1" });
      b.add("logic_probe", 19, 9, { label: "Q2" });
      b.add("logic_probe", 19, 11, { label: "Q3" });
    }),
  }),

  // ---------------- أساسيات الكهرباء ----------------
  T({
    slug: "ohms-law",
    title: "قانون أوم",
    category: "electricity-basics",
    summary: "مولد ومقاومة، مع أمبيرمتر على التسلسل وفولطمتر على التفرع.",
    explanation: [
      "الأمبيرمتر يقيس شدة التيار ويوصل على التسلسل، والفولطمتر يقيس التوتر ويوصل على التفرع.",
      "قانون أوم: U = R × I. مع 12 V و 1 kΩ تكون الشدة 12 mA.",
    ],
    tryThis: ["ضاعف المقاومة: ماذا يحدث للشدة ولسرعة الإلكترونات؟", "غيّر جهد المولد وتحقق من U = R × I."],
    lessonSlugs: [],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 8, 4, { props: { voltage: 12 } });
      b.add("resistor", 8, 10, { props: { resistance: 1000 } });
      b.wire([6, 4], [6, 10]);
      b.wire([10, 4], [10, 10]);
      b.add("ammeter", 6, 7, { vertical: true });
      b.add("voltmeter", 8, 13);
      b.wire([6, 10], [6, 13]);
      b.wire([10, 10], [10, 13]);
    }),
  }),
  T({
    slug: "voltage-divider",
    title: "مجزئ التوتر",
    category: "electricity-basics",
    summary: "مقاومتان على التسلسل تقسمان توتر المولد حسب قيمتيهما.",
    explanation: [
      "التيار نفسه يمر في المقاومتين، فيتوزع التوتر بنسبة المقاومتين: U2 = E × R2 / (R1 + R2).",
      "مع 1 kΩ و 2 kΩ على 12 V نجد 4 V و 8 V، ومجموعهما 12 V (قانون الحلقات).",
    ],
    tryThis: ["اجعل R1 = R2: كم يقرأ كل فولطمتر؟", "تحقق أن مجموع التوترين يساوي توتر المولد دائمًا."],
    lessonSlugs: [],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 10, 4, { props: { voltage: 12 } });
      b.add("resistor", 6, 10, { props: { resistance: 1000 } });
      b.add("resistor", 14, 10, { props: { resistance: 2000 } });
      b.wire([8, 4], [4, 4], [4, 10]);
      b.wire([8, 10], [12, 10]);
      b.wire([16, 10], [16, 4], [12, 4]);
      b.add("voltmeter", 6, 13);
      b.add("voltmeter", 14, 13);
      b.wire([4, 10], [4, 13]);
      b.wire([8, 10], [8, 13]);
      b.wire([12, 10], [12, 13]);
      b.wire([16, 10], [16, 13]);
    }),
  }),
  T({
    slug: "lamps-series-parallel",
    title: "مصابيح على التسلسل وعلى التفرع",
    category: "electricity-basics",
    summary: "دارتان متجاورتان بالمولد نفسه: مصباحان على التسلسل، ومصباحان على التفرع.",
    explanation: [
      "على التسلسل: يمر التيار نفسه في المصباحين ويتقاسمان التوتر، فيضيئان بضعف أقل.",
      "على التفرع: كل مصباح يأخذ توتر المولد كاملًا، فيضيء إضاءته العادية، والمولد يعطي تيارًا أكبر.",
    ],
    tryThis: ["قارن إضاءة المصابيح الأربعة.", "انقر على المولدين وقارن الشدة التي يعطيها كل منهما."],
    lessonSlugs: [],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 8, 4, { props: { voltage: 12 } });
      b.wire([6, 4], [4, 4], [4, 10]);
      b.add("lamp", 6, 10);
      b.add("lamp", 10, 10);
      b.wire([12, 10], [12, 4], [10, 4]);
      b.add("dc_source", 24, 4, { props: { voltage: 12 } });
      b.add("lamp", 24, 8);
      b.add("lamp", 24, 12);
      b.wire([22, 4], [22, 12]);
      b.wire([26, 4], [26, 12]);
    }),
  }),
  T({
    slug: "open-switch",
    title: "القاطعة المفتوحة والمغلقة",
    category: "electricity-basics",
    summary: "فولطمتر بين طرفي قاطعة: ماذا يقيس وهي مفتوحة؟ وهي مغلقة؟",
    explanation: [
      "القاطعة المفتوحة تقطع التيار (I = 0)، لكن التوتر بين طرفيها يساوي توتر المولد كله.",
      "القاطعة المغلقة تتصرف كسلك: يمر التيار، والتوتر بين طرفيها صفر.",
    ],
    tryThis: ["انقر على القاطعة أثناء التشغيل لفتحها وغلقها.", "لماذا لا يمر تيار في المقاومة والقاطعة مفتوحة رغم أن الفولطمتر يقرأ 12 V؟"],
    lessonSlugs: [],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 10, 4, { props: { voltage: 12 } });
      b.add("resistor", 6, 10, { props: { resistance: 1000 } });
      b.add("switch", 14, 10);
      b.wire([8, 4], [4, 4], [4, 10]);
      b.wire([8, 10], [12, 10]);
      b.wire([16, 10], [16, 4], [12, 4]);
      b.add("voltmeter", 14, 14);
      b.wire([12, 10], [12, 14]);
      b.wire([16, 10], [16, 14]);
    }),
  }),
];

export function getTemplate(slug: string): CircuitTemplate | undefined {
  return TEMPLATES.find((t) => t.slug === slug);
}

export function templatesForLesson(lessonSlug: string): CircuitTemplate[] {
  return TEMPLATES.filter((t) => t.lessonSlugs.includes(lessonSlug));
}

export const templateHref = (slug: string) => `/lab?template=${encodeURIComponent(slug)}`;
