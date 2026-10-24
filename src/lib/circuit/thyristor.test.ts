import { describe, expect, it } from "vitest";
import { EMPTY_MIXED_STATE, simulateMixed, type MixedOk, type MixedState } from "./mixed";
import { setProp, type Circuit } from "./model";
import { EMPTY_DC_STATE, simulate, type DcState, type SimulationOk } from "./simulate";
import { buildCircuit } from "./templates/build";

// الثايرستور والترياك مثاليان هنا (VT = 0، IH صغير جدًا) كما في قوانين الدرس. المولد 12 V، 50 Hz.
const IDEAL = { threshold: 0, ih: 1e-6 };
const U = 12;
const UMAX = U * Math.SQRT2;
const T = 0.02;
const rad = (deg: number) => (deg * Math.PI) / 180;
const idOf = (c: Circuit, label: string) => c.components.find((x) => x.label === label)!.id;

function run(c: Circuit, periods: number, start: DcState = EMPTY_DC_STATE) {
  let state = start;
  const all: SimulationOk[] = [];
  for (let i = 0; i < periods * 400; i++) {
    const r = simulate(c, { state, dt: T / 400 });
    if (!r.ok) throw new Error(r.errors[0].message);
    state = r.state;
    all.push(r);
  }
  return { all, last: all[all.length - 1], state };
}

// التقويم أحادي النوبة بثايرستور على حمولة R = 100 Ω. Th في (7,1): A (5,1)، K (9,1)، G (8,3).
// مولد النبضات CG في (10,5): G (8,5) إلى الزناد، K (12,5) إلى المهبط.
function controlledRectifier(alpha: number, withDriver = true) {
  return buildCircuit((b) => {
    b.add("ac_source", 0, 5, { vertical: true, props: { voltage: U, frequency: 50 } });
    b.add("thyristor", 7, 1, { label: "Th", props: IDEAL });
    if (withDriver) b.add("gate_driver", 10, 5, { label: "CG", props: { alpha } });
    b.add("resistor", 15, 5, { vertical: true, label: "R", props: { resistance: 100 } });
    b.add("voltmeter", 19, 5, { vertical: true, label: "VD" });
    b.wire([0, 3], [0, 1], [5, 1]);
    b.wire([9, 1], [19, 1], [19, 3]);
    b.wire([15, 1], [15, 3]);
    if (withDriver) {
      b.wire([8, 5], [8, 3]);
      b.wire([12, 5], [12, 1]);
    }
    b.wire([19, 7], [19, 9], [0, 9], [0, 7]);
    b.wire([15, 7], [15, 9]);
  });
}

describe("thyristor", () => {
  it.each([0, 60, 90, 120])("controlled half-wave rectifier, α = %i°: Umoy = Umax (1 + cos α) / 2π", (alpha) => {
    const c = controlledRectifier(alpha);
    const { last } = run(c, 3);
    expect(last.components[idOf(c, "VD")].reading!.value).toBeCloseTo((UMAX * (1 + Math.cos(rad(alpha)))) / (2 * Math.PI), 1);
  });

  it("stays blocked without a gate pulse even with VAK > 0 (forward blocking)", () => {
    const c = controlledRectifier(90, false);
    const { all } = run(c, 1);
    expect(all.every((r) => r.components[idOf(c, "Th")].thyristor!.mode === "off")).toBe(true);
    expect(Math.max(...all.map((r) => r.components[idOf(c, "Th")].thyristor!.u))).toBeCloseTo(UMAX, 1);
  });

  it("latches after the pulse ends and turns off naturally when its current reaches zero", () => {
    const c = controlledRectifier(45);
    const { all } = run(c, 2);
    // في الدور الثاني: محصور قبل 45°، مار من 45° إلى 180° (بعد انتهاء النبضة ذات 18°)، ثم محصور في النوبة السالبة.
    const at = (deg: number) => all[400 + Math.round((deg / 360) * 400) - 1].components[idOf(c, "Th")].thyristor!;
    expect(at(30).mode).toBe("off");
    expect(at(100).mode).toBe("on");
    // تيار الزناد بعد انتهاء النبضة: صفر عمليًا (بقايا هبوط التوتر الحسابي في الأسلاك).
    expect(Math.abs(at(100).ig)).toBeLessThan(1e-6);
    expect(at(170).mode).toBe("on");
    expect(at(250).mode).toBe("off");
    expect(at(250).u).toBeLessThan(0);
  });

  it("the gate driver sends no pulses without an AC source to synchronise with", () => {
    const c = buildCircuit((b) => {
      b.add("dc_source", 0, 5, { vertical: true, props: { voltage: 12 } });
      b.add("thyristor", 7, 1, { label: "Th", props: IDEAL });
      b.add("gate_driver", 10, 5, { label: "CG" });
      b.add("resistor", 15, 5, { vertical: true, props: { resistance: 100 } });
      b.wire([0, 3], [0, 1], [5, 1]);
      b.wire([9, 1], [15, 1], [15, 3]);
      b.wire([8, 5], [8, 3]);
      b.wire([12, 5], [12, 1]);
      b.wire([15, 7], [15, 9], [0, 9], [0, 7]);
    });
    expect(run(c, 1).last.components[idOf(c, "Th")].thyristor!.mode).toBe("off");
  });
});

describe("triac", () => {
  // مغيّر توتر (gradateur): الترياك TR في (7,1): A1 (5,1)، A2 (9,1)، G (6,3). نبضات في النوبتين.
  // CG مُدار في (4,5): G (6,5) إلى الزناد، K (2,5) إلى A1. المصباح H (عمودي في (13,5)) والمقياس VA (AC).
  function dimmer(alpha: number) {
    return buildCircuit((b) => {
      b.add("ac_source", 0, 5, { vertical: true, props: { voltage: U, frequency: 50 } });
      b.add("triac", 7, 1, { label: "TR", props: IDEAL });
      b.add("gate_driver", 4, 5, { reversed: true, label: "CG", props: { alpha, both: true } });
      b.add("lamp", 13, 5, { vertical: true, label: "H", props: { ratedVoltage: 12, ratedPower: 5 } });
      b.add("voltmeter", 17, 5, { vertical: true, label: "VA", props: { ac: true } });
      b.wire([0, 3], [0, 1], [5, 1]);
      b.wire([6, 5], [6, 3]);
      b.wire([2, 5], [2, 1]);
      b.wire([9, 1], [17, 1], [17, 3]);
      b.wire([13, 1], [13, 3]);
      b.wire([17, 7], [17, 9], [0, 9], [0, 7]);
      b.wire([13, 7], [13, 9]);
    });
  }

  it.each([30, 90, 135])("dimmer, α = %i°: Ueff = U √(1 − α/π + sin 2α / 2π) and P ∝ Ueff²", (alpha) => {
    const c = dimmer(alpha);
    const { last } = run(c, 3);
    const a = rad(alpha);
    const ueff = U * Math.sqrt(1 - a / Math.PI + Math.sin(2 * a) / (2 * Math.PI));
    expect(last.components[idOf(c, "VA")].reading!.value).toBeCloseTo(ueff, 1);
    expect(last.components[idOf(c, "H")].brightness).toBeCloseTo((ueff / U) ** 2, 2);
  });

  it("conducts in both directions", () => {
    const c = dimmer(30);
    const { all } = run(c, 2);
    const modes = new Set(all.slice(400).map((r) => r.components[idOf(c, "TR")].thyristor!.mode));
    expect(modes).toEqual(new Set(["off", "on", "on-reverse"]));
  });
});

describe("optotriac", () => {
  // مدخل منطقي COM ← 330 Ω ← الثنائي الضوئي (K بالأرضي). الترياك المعزول يغذي مصباحًا من مولد مستقل.
  // U في (14,3): A (11,2)، K (11,4)، A1 (17,2)، A2 (17,4).
  const circuit = buildCircuit((b) => {
    b.add("logic_input", 2, 2, { label: "COM" });
    b.add("resistor", 6, 2, { props: { resistance: 330 } });
    b.add("optotriac", 14, 3, { label: "U", props: IDEAL });
    b.add("ground", 11, 6);
    b.add("ac_source", 26, 4, { vertical: true, props: { voltage: U, frequency: 50 } });
    b.add("lamp", 19, 6, { vertical: true, label: "H", props: { ratedVoltage: 12, ratedPower: 5 } });
    b.wire([8, 2], [11, 2]);
    b.wire([11, 4], [11, 6]);
    b.wire([17, 2], [26, 2]);
    b.wire([17, 4], [19, 4]);
    b.wire([19, 8], [26, 8], [26, 6]);
  });
  function runMixed(c: Circuit, periods: number, start: MixedState = EMPTY_MIXED_STATE, t0 = 0) {
    let state = start;
    const all: MixedOk[] = [];
    for (let i = 1; i <= periods * 400; i++) {
      const r = simulateMixed(c, state, t0 + (i * T) / 400, T / 400) as MixedOk;
      if (!r.ok) throw new Error("mixed run failed");
      state = r.state;
      all.push(r);
    }
    return { all, state };
  }

  it("COM = 1: the LED fires the isolated triac every half-cycle, so the lamp is fully on", () => {
    const c = setProp(circuit, idOf(circuit, "COM"), "high", true);
    const { all } = runMixed(c, 3);
    expect(all.at(-1)!.components[idOf(c, "H")].brightness).toBeCloseTo(1, 1);
    expect(all.at(-1)!.warnings.map((w) => w.code)).not.toContain("bridge-overload");
  });

  it("COM = 0: the triac turns off at the next zero crossing and stays off", () => {
    const on = runMixed(setProp(circuit, idOf(circuit, "COM"), "high", true), 2);
    const off = runMixed(circuit, 2, on.state, 2 * T);
    expect(off.all.slice(-400).every((r) => r.components[idOf(circuit, "U")].thyristor!.mode === "off")).toBe(true);
  });
});
