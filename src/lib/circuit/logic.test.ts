import { describe, expect, it } from "vitest";
import type { ComponentKind } from "./catalog";
import { evalGate, simulateLogic, type LogicOk, type LogicValue } from "./logic";
import { addComponent, addWire, emptyCircuit, pointKey, setProp, type Circuit, type Point } from "./model";
import { runCircuit } from "./run";

function build() {
  let c: Circuit = emptyCircuit();
  return {
    add(kind: ComponentKind, x: number, y: number, props: Record<string, boolean> = {}) {
      c = addComponent(c, kind, { x, y });
      const id = c.components[c.components.length - 1].id;
      for (const [k, v] of Object.entries(props)) c = setProp(c, id, k, v);
      return id;
    },
    wire(...points: Point[]) {
      for (let i = 0; i < points.length - 1; i++) c = addWire(c, points[i], points[i + 1]);
    },
    set(id: string, high: boolean) {
      c = setProp(c, id, "high", high);
    },
    get circuit() {
      return c;
    },
  };
}

const ok = (r: ReturnType<typeof simulateLogic>): LogicOk => {
  if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("\n"));
  return r;
};

describe("gate truth tables", () => {
  const pairs: [LogicValue, LogicValue][] = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  it.each([
    ["and_gate", [0, 0, 0, 1]],
    ["or_gate", [0, 1, 1, 1]],
    ["nand_gate", [1, 1, 1, 0]],
    ["nor_gate", [1, 0, 0, 0]],
    ["xor_gate", [0, 1, 1, 0]],
  ] as const)("%s", (kind, expected) => {
    expect(pairs.map((p) => evalGate(kind, p))).toEqual(expected);
  });

  it("not_gate inverts", () => {
    expect([evalGate("not_gate", [0]), evalGate("not_gate", [1])]).toEqual([1, 0]);
  });

  it("propagates unknown values only when they matter", () => {
    expect(evalGate("and_gate", [0, "X"])).toBe(0);
    expect(evalGate("and_gate", [1, "X"])).toBe("X");
    expect(evalGate("or_gate", [1, "X"])).toBe(1);
    expect(evalGate("or_gate", [0, "X"])).toBe("X");
    expect(evalGate("xor_gate", [1, "X"])).toBe("X");
    expect(evalGate("not_gate", ["X"])).toBe("X");
  });
});

// بوابة ET في (10,0): المدخلان (7,-1) و (7,1)، والمخرج (13,0).
// مدخل منطقي في (5,y) مخرجه في (7,y)؛ مبيّن في (15,0) مدخله في (13,0). النقاط المتطابقة متصلة دون سلك.
function andCircuit(a: boolean, b: boolean) {
  const t = build();
  const inA = t.add("logic_input", 5, -1, { high: a });
  const inB = t.add("logic_input", 5, 1, { high: b });
  const gate = t.add("and_gate", 10, 0);
  const probe = t.add("logic_probe", 15, 0);
  return { t, inA, inB, gate, probe };
}

describe("simulateLogic", () => {
  it.each([
    [false, false, 0],
    [true, false, 0],
    [true, true, 1],
  ] as const)("ET(%s, %s) lights the indicator with %s", (a, b, expected) => {
    const { t, probe, gate } = andCircuit(a, b);
    const res = ok(simulateLogic(t.circuit));
    expect(res.components[probe].logic).toBe(expected);
    expect(res.components[probe].reading?.text).toBe(String(expected));
    expect(res.components[gate].logic).toBe(expected);
    expect(res.valueAt({ x: 13, y: 0 })).toBe(expected);
  });

  it("shows ? and warns when a gate input is not connected", () => {
    const t = build();
    t.add("logic_input", 5, -1, { high: true });
    const gate = t.add("and_gate", 10, 0);
    const res = ok(simulateLogic(t.circuit));
    expect(res.components[gate].logic).toBe("X");
    expect(res.warnings.some((w) => w.code === "logic-floating" && w.componentIds.includes(gate))).toBe(true);
  });

  it("refuses two outputs forcing different values on the same wire", () => {
    const t = build();
    t.add("logic_input", 0, 0, { high: true }); // مخرجه (2,0)
    t.add("logic_input", 0, 4, { high: false }); // مخرجه (2,4)
    t.wire({ x: 2, y: 0 }, { x: 2, y: 4 });
    const res = simulateLogic(t.circuit);
    expect(res.ok).toBe(false);
    expect(!res.ok && res.errors[0].code).toBe("logic-conflict");
  });

  it("remembers state in an RS latch built from two NOR gates", () => {
    const t = build();
    // NOR1 في (10,0): A (7,-1)، B (7,1)، Q (13,0). NOR2 في (10,6): A (7,5)، B (7,7)، المخرج (13,6).
    const nor1 = t.add("nor_gate", 10, 0);
    t.add("nor_gate", 10, 6);
    const R = t.add("logic_input", 5, -1); // → NOR1.A
    const S = t.add("logic_input", 5, 7); // → NOR2.B
    const q = t.add("logic_probe", 17, 0); // مدخله (15,0)
    // Q (13,0) → NOR2.A (7,5)
    t.wire({ x: 13, y: 0 }, { x: 15, y: 0 }, { x: 15, y: 3 }, { x: 5, y: 3 }, { x: 5, y: 5 }, { x: 7, y: 5 });
    // Q̄ (13,6) → NOR1.B (7,1)
    t.wire({ x: 13, y: 6 }, { x: 16, y: 6 }, { x: 16, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 1 }, { x: 7, y: 1 });

    let res = ok(simulateLogic(t.circuit));
    expect(res.components[q].logic).toBe("X"); // الحالة الابتدائية غير معروفة

    t.set(S, true);
    res = ok(simulateLogic(t.circuit, res.state));
    expect(res.components[q].logic).toBe(1); // ضبط

    t.set(S, false);
    res = ok(simulateLogic(t.circuit, res.state));
    expect(res.components[q].logic).toBe(1); // حفظ: الذاكرة تتذكر

    t.set(R, true);
    res = ok(simulateLogic(t.circuit, res.state));
    expect(res.components[q].logic).toBe(0); // مسح

    t.set(R, false);
    res = ok(simulateLogic(t.circuit, res.state));
    expect(res.components[q].logic).toBe(0); // حفظ
    expect(res.components[nor1].logic).toBe(0);
  });

  it("warns when a feedback loop keeps oscillating", () => {
    const t = build();
    t.add("not_gate", 10, 0); // A (7,0)، المخرج (13,0)
    t.wire({ x: 13, y: 0 }, { x: 13, y: 3 }, { x: 7, y: 3 }, { x: 7, y: 0 });
    const res = ok(simulateLogic(t.circuit, { outputs: { [pointKey({ x: 13, y: 0 })]: 0 }, memory: {} }));
    expect(res.warnings.some((w) => w.code === "logic-unstable")).toBe(true);
  });
});

describe("runCircuit", () => {
  it("uses the logic engine for logic circuits", () => {
    const { t } = andCircuit(true, true);
    expect(runCircuit(t.circuit).engine).toBe("logic");
  });

  it("uses the DC engine otherwise", () => {
    const t = build();
    t.add("resistor", 0, 0);
    expect(runCircuit(t.circuit).engine).toBe("dc");
  });

  it("runs logic and electrical elements together on the mixed engine", () => {
    const { t } = andCircuit(true, true);
    t.add("resistor", 20, 20);
    const r = runCircuit(t.circuit);
    expect(r.engine).toBe("mixed");
    expect(r.result.ok).toBe(true);
  });

  it("refuses elements no engine computes yet", () => {
    const { t } = andCircuit(true, true);
    t.add("oscilloscope", 20, 20);
    const r = runCircuit(t.circuit);
    expect(!r.result.ok && r.result.errors[0].code).toBe("unsupported");
  });
});
