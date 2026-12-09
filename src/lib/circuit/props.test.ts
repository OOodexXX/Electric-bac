import { describe, expect, it } from "vitest";
import { CATALOG, COMPONENT_KINDS, getDef, type NumberPropDef } from "./catalog";
import { simulateLogic } from "./logic";
import { setProp, type Circuit } from "./model";
import { checkNumber, checkProp, invalidProps } from "./props";
import { runCircuit } from "./run";
import { simulate } from "./simulate";
import { parseCircuit, serializeCircuit } from "./storage";
import { TEMPLATES } from "./templates";
import { buildCircuit } from "./templates/build";

// EB-003 (docs/development-roadmap.md): حدود صريحة لكل خاصية عددية، تطبقها لوحة الخصائص وقراءة
// الملفات والمحرك بالقاعدة نفسها (props.ts).

const numberProps = COMPONENT_KINDS.flatMap((kind) =>
  getDef(kind)
    .props.filter((p): p is NumberPropDef => p.type === "number")
    .map((def) => ({ name: `${kind}.${def.key}`, def })),
);
const ok = (def: NumberPropDef, v: number) => checkNumber(def, v) === null;

describe("numeric property bounds", () => {
  it("every numeric property has a lower bound, except the signed DC source voltage", () => {
    expect(numberProps.filter(({ def }) => def.min === undefined).map(({ name }) => name)).toEqual(["dc_source.voltage"]);
  });

  it.each(numberProps)("$name: default, NaN, ±∞, negative, zero and both sides of each bound", ({ def }) => {
    expect(ok(def, def.default)).toBe(true);
    expect(ok(def, NaN)).toBe(false);
    expect(ok(def, Infinity)).toBe(false);
    expect(ok(def, -Infinity)).toBe(false);
    if (def.min !== undefined) {
      expect(ok(def, def.min)).toBe(!def.minExclusive);
      expect(ok(def, def.min - Math.max(1e-6, Math.abs(def.min) * 1e-6))).toBe(false);
      expect(ok(def, def.min + Math.max(1e-6, Math.abs(def.min) * 1e-6))).toBe(true);
      expect(ok(def, -1)).toBe(def.min <= -1);
      expect(ok(def, 0)).toBe(def.min < 0 || (def.min === 0 && !def.minExclusive));
    }
    if (def.max !== undefined) {
      expect(ok(def, def.max)).toBe(!def.maxExclusive);
      expect(ok(def, def.max * (1 + 1e-6))).toBe(false);
      expect(ok(def, def.max * (1 - 1e-6))).toBe(true);
    }
  });

  it("states the bound and its unit in the message", () => {
    const resistance = CATALOG.resistor.props[0] as NumberPropDef;
    expect(checkNumber(resistance, 0)).toBe("القيمة يجب أن تكون أكبر من 0 Ω.");
    const beta = CATALOG.npn.props.find((p) => p.key === "beta") as NumberPropDef;
    expect(checkNumber(beta, 1)).toBeNull();
    expect(checkNumber(beta, 0.5)).toBe("القيمة يجب أن تكون أكبر من أو تساوي 1.");
    const rdsOn = CATALOG.nmos.props.find((p) => p.key === "rdsOn") as NumberPropDef;
    expect(checkNumber(rdsOn, 0.0005)).toBe("القيمة يجب أن تكون أكبر من أو تساوي 1 mΩ.");
    const alpha = CATALOG.gate_driver.props.find((p) => p.key === "alpha") as NumberPropDef;
    expect(checkNumber(alpha, 360)).toBe("القيمة يجب أن تكون أصغر من 360 °.");
  });

  it("accepts the values of the ideal models used by the lessons", () => {
    // ثنائي وثايرستور مثاليان (عتبة 0 V)، وقدح عند α = 0°، ومحول مثالي، ومولد معكوس القطبية.
    const prop = (kind: keyof typeof CATALOG, key: string) => getDef(kind).props.find((p) => p.key === key)!;
    expect(checkProp(prop("diode", "threshold"), 0)).toBeNull();
    expect(checkProp(prop("thyristor", "threshold"), 0)).toBeNull();
    expect(checkProp(prop("optotriac", "threshold"), 0)).toBeNull();
    expect(checkProp(prop("gate_driver", "alpha"), 0)).toBeNull();
    for (const key of ["rs", "xs", "rf", "xm"]) expect(checkProp(prop("transformer", key), 0)).toBeNull();
    expect(checkProp(prop("dc_source", "voltage"), -12)).toBeNull();
  });

  it("checks the type of values read from a file", () => {
    expect(checkProp(CATALOG.switch.props[0], 1)).not.toBeNull();
    expect(checkProp(CATALOG.switch.props[0], true)).toBeNull();
    expect(checkProp(CATALOG.resistor.props[0], "1000")).not.toBeNull();
    expect(checkProp(CATALOG.resistor.props[0], undefined)).not.toBeNull();
  });

  it("every template uses valid values", () => {
    for (const t of TEMPLATES) {
      for (const c of t.circuit.components) expect(invalidProps(c), `${t.slug} ${c.label}`).toEqual([]);
    }
  });
});

describe("invalid values never reach the engines", () => {
  // G (12 V) → R → G.
  const circuit = buildCircuit((b) => {
    b.add("dc_source", 0, 0, { label: "G" });
    b.add("resistor", 0, 4, { label: "R" });
    b.wire([-2, 0], [-2, 4]);
    b.wire([2, 0], [2, 4]);
  });
  const idOf = (c: Circuit, label: string) => c.components.find((x) => x.label === label)!.id;

  it("the electrical engine refuses a 0 Ω or negative resistance by name", () => {
    for (const bad of [0, -5, NaN]) {
      const r = simulate(setProp(circuit, idOf(circuit, "R"), "resistance", bad));
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.errors[0].code).toBe("invalid-prop");
      expect(r.errors[0].componentIds).toEqual([idOf(circuit, "R")]);
      expect(r.errors[0].message).toContain("R (المقاومة)");
    }
    expect(simulate(circuit).ok).toBe(true);
  });

  it("the logic engine refuses a clock at 0 Hz", () => {
    const clock = buildCircuit((b) => {
      b.add("clock", 0, 0, { label: "H" });
      b.add("logic_probe", 6, 0, { label: "S" });
      b.wire([2, 0], [4, 0]);
    });
    const r = simulateLogic(setProp(clock, idOf(clock, "H"), "frequency", 0));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].code).toBe("invalid-prop");
    expect(runCircuit(setProp(clock, idOf(clock, "H"), "frequency", -1)).result.ok).toBe(false);
  });

  it("a saved circuit with an out-of-range value is not loaded", () => {
    expect(parseCircuit(serializeCircuit(circuit))).not.toBeNull();
    expect(parseCircuit(serializeCircuit(setProp(circuit, idOf(circuit, "R"), "resistance", 0)))).toBeNull();
  });
});
