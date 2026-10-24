import { getDef } from "./catalog";
import { EMPTY_LOGIC_STATE, simulateLogic, type LogicResult, type LogicState } from "./logic";
import type { Circuit } from "./model";
import { simulate, type Issue, type SimulationResult, type TransientOptions } from "./simulate";

// يختار المحرك المناسب للدارة: محرك التيار المستمر أو محرك المنطق.
// لا يجمع الاثنين بعد: الدارات المنطقية هنا مثالية (بلا تغذية ولا توترات).

export type RunResult =
  | { engine: "dc"; result: SimulationResult }
  | { engine: "logic"; result: LogicResult };

export function runCircuit(
  circuit: Circuit,
  logicState: LogicState = EMPTY_LOGIC_STATE,
  time = 0,
  transient?: TransientOptions,
): RunResult {
  const kinds = circuit.components.filter((c) => c.kind !== "ground");
  const planned = kinds.filter((c) => getDef(c.kind).simulation === "planned");
  const logic = kinds.filter((c) => getDef(c.kind).simulation === "logic");
  const dc = kinds.filter((c) => getDef(c.kind).simulation === "dc");

  const fail = (issue: Issue): RunResult => ({
    engine: logic.length > 0 ? "logic" : "dc",
    result: { ok: false, errors: [issue], warnings: [] },
  });

  if (planned.length > 0) {
    return fail({
      code: "unsupported",
      message: `هذه العناصر لا يحاكيها المحرك بعد: ${planned.map((c) => c.label).join("، ")}. احذفها لتشغيل الدارة.`,
      componentIds: planned.map((c) => c.id),
    });
  }
  if (logic.length > 0 && dc.length > 0) {
    return fail({
      code: "mixed",
      message:
        "الدارة تجمع بين عناصر منطقية (مداخل، بوابات، مبيّنات) وعناصر كهربائية (مولد، مقاومات...). المحاكاة لا تربطهما بعد: ابنِ كل نوع في دارة مستقلة.",
      componentIds: dc.map((c) => c.id),
    });
  }
  if (logic.length > 0) return { engine: "logic", result: simulateLogic(circuit, logicState, time) };
  return { engine: "dc", result: simulate(circuit, transient) };
}
