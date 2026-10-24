import { getDef } from "./catalog";
import { EMPTY_LOGIC_STATE, logicPins, simulateLogic, type LogicOk, type LogicState, type LogicValue } from "./logic";
import { computeNets, pointKey, terminalPoints, type Circuit, type CircuitComponent, type Point } from "./model";
import {
  EMPTY_DC_STATE,
  simulate,
  stepTransient,
  type ComponentResult,
  type DcState,
  type Drive,
  type Issue,
  type SimulationOk,
} from "./simulate";
import { formatSI } from "./units";

// الدارات المختلطة: عناصر منطقية وعناصر كهربائية في دارة واحدة.
// المحركان يبقيان منفصلين، ويربطهما «جسر» على كل عقدة يلتقي فيها الجزءان:
// - مخرج منطقي على عقدة كهربائية = منبع مثالي 5 V (1) أو 0 V (0) بالنسبة للمرجع، عبر 1 Ω.
//   المخرج «؟» لا يفرض شيئًا.
// - مدخل منطقي على عقدة كهربائية بلا مخرج منطقي يقرأ توترها: ≤ 0.8 V ⇒ 0، ≥ 2 V ⇒ 1، وبينهما ؟
//   (عتبات TTL). العقدة غير المربوطة بالأرضي المشترك ⇒ ؟
// - الأرضي مشترك: المرجع الكهربائي هو أرضي المنطق. البوابات مثالية بلا مربطي تغذية.
// في كل خطوة: منطق ← كهرباء ← قراءة التوترات، ونعيد حتى لا تتغير القيم المقروءة.

export const LOGIC_HIGH_VOLTAGE = 5; // V
export const LOGIC_OUTPUT_RESISTANCE = 1; // Ω
export const LOGIC_LOW_MAX = 0.8; // V
export const LOGIC_HIGH_MIN = 2; // V
const LOGIC_OUTPUT_CURRENT_MAX = 0.02; // A: ما يتحمله مخرج منطقي عادة
const LOGIC_INPUT_VOLTAGE_MAX = 5.5; // V
const MAX_ITERATIONS = 10;

// levels: آخر قيم مقروءة على العقد التي يقرؤها المنطق (بمفتاح النقطة)، تخمين أول للخطوة التالية.
export type MixedState = { dc: DcState; logic: LogicState; levels?: Record<string, LogicValue> };
export const EMPTY_MIXED_STATE: MixedState = { dc: EMPTY_DC_STATE, logic: EMPTY_LOGIC_STATE };

export type MixedOk = {
  ok: true;
  warnings: Issue[];
  components: Record<string, ComponentResult>;
  wires: Record<string, number>;
  voltageAt: (p: Point) => number;
  valueAt: (p: Point) => LogicValue;
  state: MixedState;
  // نتيجتا المحركين، لما يخص كل واحد منهما في العرض (حركة الإلكترونات، تلوين الأسلاك المنطقية).
  dc: SimulationOk;
  logic: LogicOk;
};
export type MixedError = { ok: false; errors: Issue[]; warnings: Issue[] };
export type MixedResult = MixedOk | MixedError;

export function readLevel(voltage: number): LogicValue {
  if (voltage <= LOGIC_LOW_MAX) return 0;
  if (voltage >= LOGIC_HIGH_MIN) return 1;
  return "X";
}

const engineOf = (c: CircuitComponent) => getDef(c.kind).simulation;

// نقاط الجسر: مخارج منطقية على عقد فيها عنصر كهربائي (driven)، ونقطة واحدة لكل عقدة كهربائية
// فيها مداخل منطقية دون مخرج منطقي (sensed).
export function bridgePoints(circuit: Circuit) {
  const nets = computeNets(circuit);
  const electrical = new Set<string>();
  for (const c of circuit.components) {
    if (engineOf(c) === "dc") for (const p of terminalPoints(c)) electrical.add(nets.netOf(p));
  }
  const driven: { point: Point; owner: CircuitComponent }[] = [];
  const drivenNets = new Set<string>();
  const inputsByNet = new Map<string, { point: Point; owner: CircuitComponent }[]>();
  for (const c of circuit.components) {
    if (engineOf(c) !== "logic") continue;
    const pins = logicPins(c);
    if (!pins) continue;
    for (const p of pins.outputs) {
      const net = nets.netOf(p);
      if (!electrical.has(net)) continue;
      driven.push({ point: p, owner: c });
      drivenNets.add(net);
    }
    for (const p of pins.inputs) {
      const net = nets.netOf(p);
      if (electrical.has(net)) inputsByNet.set(net, [...(inputsByNet.get(net) ?? []), { point: p, owner: c }]);
    }
  }
  const sensed = [...inputsByNet.entries()]
    .filter(([net]) => !drivenNets.has(net))
    .map(([, inputs]) => ({ point: inputs[0].point, owners: inputs.map((i) => i.owner) }));
  return { driven, sensed };
}

// تقسيم الدارة إلى جزأيها ونقاط الجسر، محفوظ لكل دارة (لا تُعدَّل في مكانها).
const prepared = new WeakMap<Circuit, { dcCircuit: Circuit; logicCircuit: Circuit } & ReturnType<typeof bridgePoints>>();
function prepare(circuit: Circuit) {
  let p = prepared.get(circuit);
  if (!p) {
    p = {
      dcCircuit: { ...circuit, components: circuit.components.filter((c) => engineOf(c) === "dc") },
      logicCircuit: { ...circuit, components: circuit.components.filter((c) => engineOf(c) === "logic") },
      ...bridgePoints(circuit),
    };
    prepared.set(circuit, p);
  }
  return p;
}

// خطوة واحدة: بدون dt حل دائم (لا مكثفات ولا مؤقتات تتقدم)، ومع dt خطوة زمنية تنتهي عند time.
export function simulateMixed(circuit: Circuit, state: MixedState = EMPTY_MIXED_STATE, time = 0, dt?: number): MixedResult {
  const { dcCircuit, logicCircuit, driven, sensed } = prepare(circuit);

  let levels = sensed.map((s) => state.levels?.[pointKey(s.point)] ?? ("X" as LogicValue));
  let logic: LogicOk | null = null;
  let dc: SimulationOk | null = null;
  let drives: (Drive & { owner: CircuitComponent })[] = [];
  let settled = false;
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const l = simulateLogic(logicCircuit, state.logic, time, sensed.map((s, k) => ({ point: s.point, value: levels[k] })));
    if (!l.ok) return l;
    logic = l;
    drives = driven.flatMap(({ point, owner }) => {
      const v = l.valueAt(point);
      if (v === "X") return [];
      return [{ point, owner, voltage: v === 1 ? LOGIC_HIGH_VOLTAGE : 0, resistance: LOGIC_OUTPUT_RESISTANCE }];
    });
    const bridge = { drives };
    const d = dt === undefined ? simulate(dcCircuit, undefined, bridge) : stepTransient(dcCircuit, state.dc, dt, bridge);
    if (!d.ok) return { ok: false, errors: d.errors, warnings: [...d.warnings, ...l.warnings] };
    dc = d;
    const next = sensed.map((s) => (d.floatingAt(s.point) ? "X" : readLevel(d.voltageAt(s.point))));
    if (next.every((v, k) => v === levels[k])) {
      settled = true;
      break;
    }
    levels = next;
  }
  const l = logic!;
  const d = dc!;

  const warnings: Issue[] = [...d.warnings, ...l.warnings];
  drives.forEach((drive, i) => {
    const current = d.drives[i];
    if (Math.abs(current) > LOGIC_OUTPUT_CURRENT_MAX) {
      warnings.push({
        code: "bridge-overload",
        message: `المخرج المنطقي ${drive.owner.label} يقدم ${formatSI(Math.abs(current), "A")}، أكثر مما يتحمله مخرج منطقي (حوالي 20 mA). في الواقع نضع ترانزستورًا أو مرحلًا بين المخرج والحمولة.`,
        componentIds: [drive.owner.id],
      });
    }
  });
  for (const s of sensed) {
    const ids = s.owners.map((o) => o.id);
    const labels = [...new Set(s.owners.map((o) => o.label))].join("، ");
    if (d.floatingAt(s.point)) {
      warnings.push({
        code: "bridge-floating",
        message: `مدخل ${labels} موصول بجزء كهربائي لا يتصل بالأرضي المشترك (مثلًا خلف قاطعة مفتوحة)، فقيمته غير محددة (؟). أضف مقاومة تربطه بالأرضي أو بالتغذية.`,
        componentIds: ids,
      });
    } else if (d.voltageAt(s.point) > LOGIC_INPUT_VOLTAGE_MAX) {
      warnings.push({
        code: "bridge-overvoltage",
        message: `مدخل ${labels} يستقبل ${formatSI(d.voltageAt(s.point), "V")}، أكثر من 5 V التي تعمل بها الدارات المنطقية هنا. في الواقع قد يتلف: غذِّ الجزأين بالتوتر نفسه.`,
        componentIds: ids,
      });
    }
  }
  if (!settled) {
    warnings.push({
      code: "logic-unstable",
      message: "الجزءان المنطقي والكهربائي لا يستقران معًا: كل واحد يغيّر الآخر باستمرار. القيم المعروضة لحظية.",
      componentIds: [...driven.map((x) => x.owner.id), ...sensed.flatMap((s) => s.owners.map((o) => o.id))],
    });
  }

  return {
    ok: true,
    warnings,
    components: { ...d.components, ...l.components },
    wires: d.wires,
    voltageAt: d.voltageAt,
    valueAt: l.valueAt,
    state: {
      dc: d.state,
      logic: l.state,
      levels: Object.fromEntries(sensed.map((s, k) => [pointKey(s.point), levels[k]])),
    },
    dc: d,
    logic: l,
  };
}
