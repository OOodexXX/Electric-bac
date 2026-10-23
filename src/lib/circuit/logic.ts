import { getDef, type ComponentKind } from "./catalog";
import { computeNets, pointKey, terminalPoints, type Circuit, type CircuitComponent, type Point } from "./model";
import type { ComponentResult, Issue } from "./simulate";

// محرك المنطق التوافقي (الجزء أ): مداخل منطقية، بوابات، مبيّنات.
//
// ثلاث قيم: 0 و 1 و "X" (غير محددة: مدخل غير موصول، أو ذاكرة لم تُحدَّد حالتها بعد).
// البوابات بلا تأخير زمني. الحساب تكراري (Gauss-Seidel) حتى الاستقرار، مع تذكّر الحالة السابقة
// لمخارج البوابات، فتعمل الدارات ذات التغذية الراجعة كالقلاب RS المبني ببوابتين.

export type LogicValue = 0 | 1 | "X";

// القيمة الأخيرة لكل مخرج بوابة، مفتاحها نقطة المخرج على الشبكة. تُمرَّر إلى الحساب التالي.
export type LogicState = Record<string, LogicValue>;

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

type GateKind = "not_gate" | "and_gate" | "or_gate" | "nand_gate" | "nor_gate" | "xor_gate";
const GATES: GateKind[] = ["not_gate", "and_gate", "or_gate", "nand_gate", "nor_gate", "xor_gate"];
const isGate = (k: ComponentKind): k is GateKind => (GATES as ComponentKind[]).includes(k);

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

export function simulateLogic(circuit: Circuit, previous: LogicState = {}): LogicResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];

  const nets = computeNets(circuit);
  const netOf = (p: Point) => nets.netOf(p);

  // المصادر (من يفرض قيمة على العقدة): المداخل المنطقية ومخارج البوابات.
  type Driver = { comp: CircuitComponent; key: string };
  const drivers = new Map<string, Driver[]>();
  const driverValue = new Map<string, LogicValue>(); // بمفتاح نقطة المخرج
  const addDriver = (comp: CircuitComponent, p: Point, value: LogicValue) => {
    const key = pointKey(p);
    const list = drivers.get(netOf(p)) ?? [];
    list.push({ comp, key });
    drivers.set(netOf(p), list);
    driverValue.set(key, value);
  };

  const gates: { comp: CircuitComponent; kind: GateKind; inputs: Point[]; output: Point }[] = [];
  for (const c of circuit.components) {
    const t = terminalPoints(c);
    if (c.kind === "logic_input") addDriver(c, t[0], c.props.high === true ? 1 : 0);
    else if (isGate(c.kind)) {
      const output = t[t.length - 1];
      gates.push({ comp: c, kind: c.kind, inputs: t.slice(0, -1), output });
      addDriver(c, output, previous[pointKey(output)] ?? "X");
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

  let stable = false;
  for (let pass = 0; pass < MAX_PASSES && !stable; pass++) {
    stable = true;
    for (const g of gates) {
      const out = evalGate(g.kind, g.inputs.map((p) => netValue(netOf(p))));
      const key = pointKey(g.output);
      if (driverValue.get(key) !== out) {
        driverValue.set(key, out);
        stable = false;
      }
    }
  }

  // فحص كل عقدة لها مصادر (وليس فقط ما قرأته البوابات) لاكتشاف التعارض.
  for (const net of drivers.keys()) netValue(net);
  if (conflicts.size > 0) {
    const ids = new Set<string>();
    for (const net of conflicts) drivers.get(net)!.forEach((d) => ids.add(d.comp.id));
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

  // مداخل غير موصولة بأي مصدر.
  for (const c of circuit.components) {
    if (!isGate(c.kind) && c.kind !== "logic_probe") continue;
    const t = terminalPoints(c);
    const inputs = c.kind === "logic_probe" ? t : t.slice(0, -1);
    const names = getDef(c.kind).terminals;
    const floating = inputs
      .map((p, i) => ({ p, name: names[i].name }))
      .filter(({ p }) => !(drivers.get(netOf(p))?.length));
    if (floating.length > 0) {
      warnings.push({
        code: "logic-floating",
        message: `${c.label}: ${floating.length === 1 ? "المدخل" : "المداخل"} ${floating.map((f) => f.name).join("، ")} غير ${floating.length === 1 ? "موصول" : "موصولة"} بأي مصدر، فقيمته غير محددة (؟).`,
        componentIds: [c.id],
      });
    }
  }

  const components: Record<string, ComponentResult> = {};
  for (const c of circuit.components) {
    const t = terminalPoints(c);
    let logic: LogicValue | undefined;
    if (c.kind === "logic_input") logic = c.props.high === true ? 1 : 0;
    else if (isGate(c.kind)) logic = driverValue.get(pointKey(t[t.length - 1]));
    else if (c.kind === "logic_probe") logic = netValue(netOf(t[0]));
    if (logic === undefined) continue;
    components[c.id] = {
      current: 0,
      voltage: 0,
      power: 0,
      logic,
      ...(c.kind === "logic_probe" ? { reading: { value: logic === 1 ? 1 : 0, unit: "", text: logicText(logic) } } : {}),
    };
  }

  const state: LogicState = {};
  for (const g of gates) state[pointKey(g.output)] = driverValue.get(pointKey(g.output))!;

  return { ok: true, warnings, components, valueAt: (p) => netValue(netOf(p)), state };
}
