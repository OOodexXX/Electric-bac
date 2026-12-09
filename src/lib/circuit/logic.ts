import { getDef, type ComponentKind } from "./catalog";
import { computeNets, pointKey, terminalPoints, type Circuit, type CircuitComponent, type Point } from "./model";
import { invalidPropsIssue } from "./props";
import type { ComponentResult, Issue } from "./simulate";

// محرك المنطق: توافقي (بوابات) وتعاقبي (قلابات، عدادات، سجلات) مع الزمن.
//
// - ثلاث قيم: 0 و 1 و "X" (غير محددة: مدخل غير موصول، أو ذاكرة بوابات لم تُضبط بعد).
// - البوابات بلا تأخير زمني. الحساب تكراري (Gauss-Seidel) حتى الاستقرار.
// - مولد الساعة: إشارة مربعة تبدأ بـ 0، تواترها f، تُحسب من الزمن t.
// - القلابات D و T و JK و RSH والعداد والسجل: تتغير عند الجبهة الصاعدة لمدخل الساعة (0 → 1).
//   القلاب RS (علبة) يعمل بالمستوى. مدخل R في العداد يصفّره بالمستوى (فورًا).
// - عند التشغيل تبدأ القلابات والعدادات والسجلات بالحالة 0 (افتراض «تصفير عند التشغيل»).
//   الذاكرة المبنية من البوابات تبدأ بـ X كما في الواقع.
// - بعد كل استقرار نكشف الجبهات ونحدّث العناصر التعاقبية معًا، ثم نعيد الاستقرار:
//   هكذا تعمل العدادات اللاتزامنية (مخرج قلاب = ساعة القلاب التالي).

export type LogicValue = 0 | 1 | "X";

export type Memory = { q?: LogicValue; clk?: LogicValue; count?: number | "X"; bits?: LogicValue[] };

// تُمرَّر من حساب إلى الذي يليه: آخر قيم مخارج البوابات (بمفتاح نقطة المخرج) وذاكرة العناصر (بمعرّفها).
export type LogicState = { outputs: Record<string, LogicValue>; memory: Record<string, Memory> };
export const EMPTY_LOGIC_STATE: LogicState = { outputs: {}, memory: {} };

export type LogicOk = {
  ok: true;
  warnings: Issue[];
  components: Record<string, ComponentResult>;
  valueAt: (p: Point) => LogicValue;
  state: LogicState;
};
export type LogicError = { ok: false; errors: Issue[]; warnings: Issue[] };
export type LogicResult = LogicOk | LogicError;

const MAX_PASSES = 100;
const MAX_ROUNDS = 64;

type GateKind = "not_gate" | "and_gate" | "or_gate" | "nand_gate" | "nor_gate" | "xor_gate";
const GATES: GateKind[] = ["not_gate", "and_gate", "or_gate", "nand_gate", "nor_gate", "xor_gate"];
const isGate = (k: ComponentKind): k is GateKind => (GATES as ComponentKind[]).includes(k);

type SeqKind = "d_flipflop" | "t_flipflop" | "jk_flipflop" | "rsh_flipflop" | "counter4" | "shift_register4";
const SEQS: SeqKind[] = ["d_flipflop", "t_flipflop", "jk_flipflop", "rsh_flipflop", "counter4", "shift_register4"];
const isSeq = (k: ComponentKind): k is SeqKind => (SEQS as ComponentKind[]).includes(k);

// عدد مداخل كل عنصر (الباقي مخارج)، حسب ترتيب الأطراف في catalog.ts.
const INPUT_COUNT: Partial<Record<ComponentKind, number>> = {
  rs_latch: 2,
  d_flipflop: 2,
  t_flipflop: 2,
  jk_flipflop: 3,
  rsh_flipflop: 3,
  counter4: 2,
  shift_register4: 2,
};
// موضع مدخل الساعة بين المداخل.
const CLOCK_INPUT: Record<SeqKind, number> = {
  d_flipflop: 1,
  t_flipflop: 1,
  jk_flipflop: 1,
  rsh_flipflop: 1,
  counter4: 0,
  shift_register4: 1,
};

const not = (a: LogicValue): LogicValue => (a === "X" ? "X" : a === 1 ? 0 : 1);
const and = (xs: LogicValue[]): LogicValue => (xs.includes(0) ? 0 : xs.includes("X") ? "X" : 1);
const or = (xs: LogicValue[]): LogicValue => (xs.includes(1) ? 1 : xs.includes("X") ? "X" : 0);

export function evalGate(kind: GateKind, inputs: LogicValue[]): LogicValue {
  switch (kind) {
    case "not_gate":
      return not(inputs[0]);
    case "and_gate":
      return and(inputs);
    case "or_gate":
      return or(inputs);
    case "nand_gate":
      return not(and(inputs));
    case "nor_gate":
      return not(or(inputs));
    case "xor_gate":
      return inputs.includes("X") ? "X" : inputs.filter((v) => v === 1).length % 2 === 1 ? 1 : 0;
  }
}

export const logicText = (v: LogicValue) => (v === "X" ? "?" : String(v));

// ---------- الساعة ----------

export function clockValue(frequency: number, time: number): LogicValue {
  if (!(frequency > 0)) return 0;
  return Math.floor(time * frequency * 2 + 1e-9) % 2 === 1 ? 1 : 0;
}

export function clockFrequencies(circuit: Circuit): number[] {
  return circuit.components.filter((c) => c.kind === "clock").map((c) => c.props.frequency as number).filter((f) => f > 0);
}

// زمن أقرب جبهة (صاعدة أو نازلة) لأي ساعة بعد t.
export function nextClockEdge(circuit: Circuit, time: number): number | null {
  const edges = clockFrequencies(circuit).map((f) => (Math.floor(time * f * 2 + 1e-9) + 1) / (f * 2));
  return edges.length ? Math.min(...edges) : null;
}

// ---------- القلابات ----------

function sampleEdge(kind: SeqKind, inputs: LogicValue[], mem: Memory): Memory {
  const q = mem.q ?? 0;
  switch (kind) {
    case "d_flipflop":
      return { ...mem, q: inputs[0] };
    case "t_flipflop":
      return { ...mem, q: inputs[0] === 1 ? not(q) : inputs[0] === 0 ? q : "X" };
    case "jk_flipflop": {
      const [j, , k] = inputs;
      if (j === "X" || k === "X") return { ...mem, q: "X" };
      return { ...mem, q: j === 0 && k === 0 ? q : j === 1 && k === 0 ? 1 : j === 0 && k === 1 ? 0 : not(q) };
    }
    case "rsh_flipflop": {
      const [s, , r] = inputs;
      if (s === "X" || r === "X" || (s === 1 && r === 1)) return { ...mem, q: "X" };
      return { ...mem, q: s === 1 ? 1 : r === 1 ? 0 : q };
    }
    case "counter4": {
      const n = mem.count ?? 0;
      return { ...mem, count: n === "X" ? "X" : (n + 1) % 16 };
    }
    case "shift_register4": {
      const bits = mem.bits ?? [0, 0, 0, 0];
      return { ...mem, bits: [inputs[0], bits[0], bits[1], bits[2]] };
    }
  }
}

function seqOutputs(kind: SeqKind, mem: Memory): LogicValue[] {
  if (kind === "counter4") {
    const n = mem.count ?? 0;
    return [0, 1, 2, 3].map((i) => (n === "X" ? "X" : (((n >> i) & 1) as 0 | 1)));
  }
  if (kind === "shift_register4") return mem.bits ?? [0, 0, 0, 0];
  const q = mem.q ?? 0;
  return [q, not(q)];
}

// قيمة يفرضها الجزء الكهربائي على عقدة منطقية (توتر مقروء بعتبتين، انظر mixed.ts).
export type ExternalDriver = { point: Point; value: LogicValue };

export function simulateLogic(
  circuit: Circuit,
  previous: LogicState = EMPTY_LOGIC_STATE,
  time = 0,
  external: ExternalDriver[] = [],
): LogicResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  // تواتر ساعة غير صالح (0 أو سالب) لا يصل إلى الحساب.
  const invalid = invalidPropsIssue(circuit);
  if (invalid) return { ok: false, errors: [invalid], warnings };

  const nets = computeNets(circuit);
  const netOf = (p: Point) => nets.netOf(p);

  // المصادر: كل نقطة مخرج تفرض قيمة على عقدتها. comp غائب للمصادر الخارجية.
  type Driver = { comp?: CircuitComponent; key: string };
  const drivers = new Map<string, Driver[]>();
  const driverValue = new Map<string, LogicValue>();
  const addDriver = (comp: CircuitComponent | undefined, p: Point, value: LogicValue, key = pointKey(p)) => {
    const list = drivers.get(netOf(p)) ?? [];
    list.push({ comp, key });
    drivers.set(netOf(p), list);
    driverValue.set(key, value);
  };
  external.forEach((e, i) => addDriver(undefined, e.point, e.value, `external:${i}`));
  const setOutputs = (outputs: Point[], values: LogicValue[]) => {
    let changed = false;
    outputs.forEach((p, i) => {
      const key = pointKey(p);
      if (driverValue.get(key) !== values[i]) {
        driverValue.set(key, values[i]);
        changed = true;
      }
    });
    return changed;
  };

  const memory: Record<string, Memory> = {};
  type Element = { comp: CircuitComponent; inputs: Point[]; outputs: Point[] };
  const gates: (Element & { kind: GateKind })[] = [];
  const latches: Element[] = [];
  const seqs: (Element & { kind: SeqKind })[] = [];

  for (const c of circuit.components) {
    const t = terminalPoints(c);
    if (c.kind === "logic_input") addDriver(c, t[0], c.props.high === true ? 1 : 0);
    else if (c.kind === "clock") addDriver(c, t[0], clockValue(c.props.frequency as number, time));
    else if (isGate(c.kind)) {
      const output = t[t.length - 1];
      gates.push({ comp: c, kind: c.kind, inputs: t.slice(0, -1), outputs: [output] });
      addDriver(c, output, previous.outputs[pointKey(output)] ?? "X");
    } else if (c.kind === "rs_latch" || isSeq(c.kind)) {
      const n = INPUT_COUNT[c.kind]!;
      const el = { comp: c, inputs: t.slice(0, n), outputs: t.slice(n) };
      memory[c.id] = { ...(previous.memory[c.id] ?? {}) };
      const values = c.kind === "rs_latch" ? seqOutputs("d_flipflop", memory[c.id]) : seqOutputs(c.kind, memory[c.id]);
      el.outputs.forEach((p, i) => addDriver(c, p, values[i]));
      if (c.kind === "rs_latch") latches.push(el);
      else seqs.push({ ...el, kind: c.kind });
    }
  }

  // قيمة العقدة: قيمة مصدرها الوحيد، أو X إذا لم يكن لها مصدر أو تعارض مصدران.
  const conflicts = new Set<string>();
  const netValue = (net: string): LogicValue => {
    const list = drivers.get(net);
    if (!list || list.length === 0) return "X";
    const values = list.map((d) => driverValue.get(d.key)!);
    const known = values.filter((v) => v !== "X");
    if (known.length > 0 && known.some((v) => v !== known[0])) {
      conflicts.add(net);
      return "X";
    }
    return values.every((v) => v === values[0]) ? values[0] : "X";
  };
  const read = (p: Point) => netValue(netOf(p));

  const forbidden = new Set<string>();

  // استقرار الجزء التوافقي: البوابات والقلاب RS (بالمستوى).
  const settle = () => {
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      let changed = false;
      for (const g of gates) changed = setOutputs(g.outputs, [evalGate(g.kind, g.inputs.map(read))]) || changed;
      for (const l of latches) {
        const [s, r] = l.inputs.map(read);
        const mem = memory[l.comp.id];
        let values: LogicValue[];
        if (s === 1 && r === 1) {
          forbidden.add(l.comp.id);
          values = [0, 0];
        } else {
          const q = s === 1 && r === 0 ? 1 : s === 0 && r === 1 ? 0 : s === 0 && r === 0 ? (mem.q ?? 0) : "X";
          mem.q = q;
          values = [q, not(q)];
        }
        changed = setOutputs(l.outputs, values) || changed;
      }
      if (!changed) return true;
    }
    return false;
  };

  let stable = true;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    stable = settle() && stable;
    // كل العناصر التعاقبية تقرأ مداخلها في اللحظة نفسها، ثم تتحدث معًا.
    const updates: [(typeof seqs)[number], Memory][] = [];
    for (const s of seqs) {
      const inputs = s.inputs.map(read);
      const mem = memory[s.comp.id];
      const clk = inputs[CLOCK_INPUT[s.kind]];
      const rising = mem.clk === 0 && clk === 1;
      let next: Memory = { ...mem, clk };
      if (rising) next = { ...sampleEdge(s.kind, inputs, mem), clk };
      if (s.kind === "rsh_flipflop" && rising && inputs[0] === 1 && inputs[2] === 1) forbidden.add(s.comp.id);
      if (s.kind === "counter4" && inputs[1] === 1) next = { ...next, count: 0 };
      updates.push([s, next]);
    }
    let changed = false;
    for (const [s, next] of updates) {
      memory[s.comp.id] = next;
      changed = setOutputs(s.outputs, seqOutputs(s.kind, next)) || changed;
    }
    if (!changed) break;
  }

  // فحص كل عقدة لها مصادر لاكتشاف التعارض.
  for (const net of drivers.keys()) netValue(net);
  if (conflicts.size > 0) {
    const ids = new Set<string>();
    for (const net of conflicts) drivers.get(net)!.forEach((d) => d.comp && ids.add(d.comp.id));
    const labels = circuit.components.filter((c) => ids.has(c.id)).map((c) => c.label);
    errors.push({
      code: "logic-conflict",
      message: `تعارض: المخارج ${labels.join("، ")} موصولة ببعضها وتفرض قيمًا مختلفة (0 و 1) على السلك نفسه. لا يجوز وصل مخرجين معًا.`,
      componentIds: [...ids],
    });
    return { ok: false, errors, warnings };
  }

  if (!stable) {
    warnings.push({
      code: "logic-unstable",
      message: "الدارة لا تستقر: قيمها تتبدل باستمرار (حلقة تغذية راجعة متذبذبة). القيم المعروضة لحظية.",
      componentIds: gates.map((g) => g.comp.id),
    });
  }
  for (const id of forbidden) {
    const c = circuit.components.find((x) => x.id === id)!;
    warnings.push({
      code: "logic-forbidden",
      message: `${c.label}: الحالة الممنوعة S = R = 1. ${c.kind === "rs_latch" ? "المخرجان Q و Q̄ يصبحان 0 معًا، وهذا يناقض تعريفهما." : "حالة القلاب بعد الجبهة غير محددة (؟)."}`,
      componentIds: [id],
    });
  }

  // مداخل غير موصولة بأي مصدر.
  for (const c of circuit.components) {
    const n = c.kind === "logic_probe" ? 1 : isGate(c.kind) ? getDef(c.kind).terminals.length - 1 : INPUT_COUNT[c.kind];
    if (!n) continue;
    const t = terminalPoints(c).slice(0, n);
    const names = getDef(c.kind).terminals;
    const floating = t.map((p, i) => ({ p, name: names[i].name })).filter(({ p }) => !drivers.get(netOf(p))?.length);
    if (floating.length > 0) {
      warnings.push({
        code: "logic-floating",
        message: `${c.label}: ${floating.length === 1 ? "المدخل" : "المداخل"} ${floating.map((f) => f.name).join("، ")} غير ${floating.length === 1 ? "موصول" : "موصولة"} بأي مصدر، فقيمته غير محددة (؟).`,
        componentIds: [c.id],
      });
    }
  }

  const components: Record<string, ComponentResult> = {};
  const result = (logic: LogicValue, text?: string): ComponentResult => ({
    current: 0,
    voltage: 0,
    power: 0,
    logic,
    ...(text !== undefined ? { reading: { value: logic === 1 ? 1 : 0, unit: "", text } } : {}),
  });
  for (const c of circuit.components) {
    const t = terminalPoints(c);
    const out = (i: number) => driverValue.get(pointKey(t[i]))!;
    if (c.kind === "logic_input") components[c.id] = result(c.props.high === true ? 1 : 0);
    else if (c.kind === "clock") components[c.id] = result(out(0));
    else if (isGate(c.kind)) components[c.id] = result(out(t.length - 1));
    else if (c.kind === "logic_probe") {
      const v = read(t[0]);
      components[c.id] = result(v, logicText(v));
    } else if (c.kind === "counter4") {
      const n = memory[c.id].count ?? 0;
      components[c.id] = result(out(2), `N = ${n === "X" ? "?" : n}`);
    } else if (c.kind === "shift_register4") {
      components[c.id] = result(out(2), (memory[c.id].bits ?? [0, 0, 0, 0]).map(logicText).join(" "));
    } else if (c.kind === "rs_latch" || isSeq(c.kind)) {
      const q = out(INPUT_COUNT[c.kind]!);
      components[c.id] = result(q, `Q = ${logicText(q)}`);
    }
  }

  const outputs: Record<string, LogicValue> = {};
  for (const g of gates) outputs[pointKey(g.outputs[0])] = driverValue.get(pointKey(g.outputs[0]))!;

  return { ok: true, warnings, components, valueAt: read, state: { outputs, memory } };
}

// مداخل كل عنصر منطقي ومخارجه (نقاط الشبكة)، لربطه بالجزء الكهربائي في الدارات المختلطة.
export function logicPins(c: CircuitComponent): { inputs: Point[]; outputs: Point[] } | null {
  const t = terminalPoints(c);
  if (c.kind === "logic_input" || c.kind === "clock") return { inputs: [], outputs: [t[0]] };
  if (c.kind === "logic_probe") return { inputs: [t[0]], outputs: [] };
  if (isGate(c.kind)) return { inputs: t.slice(0, -1), outputs: [t[t.length - 1]] };
  const n = INPUT_COUNT[c.kind];
  return n === undefined ? null : { inputs: t.slice(0, n), outputs: t.slice(n) };
}
