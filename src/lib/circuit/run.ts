import { getDef } from "./catalog";
import { EMPTY_LOGIC_STATE, simulateLogic, type LogicResult, type LogicState } from "./logic";
import { simulateMixed, type MixedResult } from "./mixed";
import type { Circuit } from "./model";
import { EMPTY_DC_STATE, simulate, type Issue, type SimulationResult, type TransientOptions } from "./simulate";

// يختار المحرك المناسب للدارة: محرك التيار المستمر، أو محرك المنطق، أو الاثنين معًا
// مربوطين بالجسر (mixed.ts) إذا جمعت الدارة عناصر من النوعين.

export type RunResult =
  | { engine: "dc"; result: SimulationResult }
  | { engine: "logic"; result: LogicResult }
  | { engine: "mixed"; result: MixedResult };

export function isMixedCircuit(circuit: Circuit): boolean {
  const kinds = circuit.components.filter((c) => c.kind !== "ground").map((c) => getDef(c.kind).simulation);
  return kinds.includes("logic") && kinds.includes("dc");
}

export function runCircuit(
  circuit: Circuit,
  logicState: LogicState = EMPTY_LOGIC_STATE,
  time = 0,
  transient?: TransientOptions,
): RunResult {
  const kinds = circuit.components.filter((c) => c.kind !== "ground");
  const planned = kinds.filter((c) => getDef(c.kind).simulation === "planned");
  const logic = kinds.filter((c) => getDef(c.kind).simulation === "logic");

  if (planned.length > 0) {
    // الأسماء، ثم سبب كل نوع مرة واحدة: النتيجة الغائبة لا تعني أن العنصر لا يعمل.
    const reasons = [...new Set(planned.map((c) => c.kind))].map((k) => `${getDef(k).label}: ${getDef(k).plannedReason}`);
    const issue: Issue = {
      code: "unsupported",
      message: `هذه العناصر لا يحاكيها المحرك بعد: ${planned.map((c) => c.label).join("، ")}. ${reasons.join(" ")} احذفها لتشغيل الدارة.`,
      componentIds: planned.map((c) => c.id),
    };
    return { engine: logic.length > 0 ? "logic" : "dc", result: { ok: false, errors: [issue], warnings: [] } };
  }
  if (isMixedCircuit(circuit)) {
    const state = { dc: transient?.state ?? EMPTY_DC_STATE, logic: logicState };
    return { engine: "mixed", result: simulateMixed(circuit, state, time, transient?.dt) };
  }
  if (logic.length > 0) return { engine: "logic", result: simulateLogic(circuit, logicState, time) };
  return { engine: "dc", result: simulate(circuit, transient) };
}
