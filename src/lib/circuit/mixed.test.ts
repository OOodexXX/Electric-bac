import { describe, expect, it } from "vitest";
import { EMPTY_MIXED_STATE, readLevel, simulateMixed, type MixedOk, type MixedState } from "./mixed";
import { setProp, type Circuit } from "./model";
import { simulate, type SimulationOk } from "./simulate";
import { buildCircuit, type Builder } from "./templates/build";
import { getTemplate } from "./templates";

const ok = (r: ReturnType<typeof simulateMixed>): MixedOk => {
  if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("\n"));
  return r;
};
const idOf = (c: Circuit, label: string) => c.components.find((x) => x.label === label)!.id;
const codes = (r: MixedOk) => r.warnings.map((w) => w.code);

describe("readLevel (TTL thresholds)", () => {
  it("reads ≤ 0.8 V as 0, ≥ 2 V as 1, and in between as unknown", () => {
    expect(readLevel(0)).toBe(0);
    expect(readLevel(0.8)).toBe(0);
    expect(readLevel(1.5)).toBe("X");
    expect(readLevel(2)).toBe(1);
    expect(readLevel(5)).toBe(1);
  });
});

describe("logic → electrical", () => {
  // مدخل منطقي IN يغذي مصباحًا مربوطًا بالأرضي. لا مولد في الدارة.
  const lampCircuit = (ratedPower: number) =>
    buildCircuit((b) => {
      b.add("logic_input", 0, 0, { label: "IN" });
      b.wire([2, 0], [6, 0], [6, 1]);
      b.add("lamp", 6, 3, { vertical: true, label: "H", props: { ratedVoltage: 5, ratedPower } });
      b.wire([6, 5], [6, 6]);
      b.add("ground", 6, 6);
    });

  it("a logic 1 is a 5 V source, a logic 0 is 0 V", () => {
    // 5 V / 0.05 W ⇒ 500 Ω ⇒ 10 mA.
    let c = lampCircuit(0.05);
    let r = ok(simulateMixed(c));
    expect(r.components[idOf(c, "H")].voltage).toBe(0);
    c = setProp(c, idOf(c, "IN"), "high", true);
    r = ok(simulateMixed(c));
    expect(r.components[idOf(c, "H")].voltage).toBeCloseTo(5, 1);
    expect(r.components[idOf(c, "H")].current).toBeCloseTo(0.01, 3);
    expect(codes(r)).not.toContain("no-source");
    expect(codes(r)).not.toContain("bridge-overload");
  });

  it("warns when a logic output has to supply more than about 20 mA", () => {
    // 5 V / 1 W ⇒ 25 Ω ⇒ 0.2 A.
    let c = lampCircuit(1);
    c = setProp(c, idOf(c, "IN"), "high", true);
    expect(codes(ok(simulateMixed(c)))).toContain("bridge-overload");
  });
});

describe("electrical → logic", () => {
  // مولد، قاطعة K، مقاومة سحب إلى الأرضي، ومبيّن منطقي على العقدة بين القاطعة والمقاومة.
  const switchCircuit = (volts: number, pullDown = true) =>
    buildCircuit((b) => {
      b.add("dc_source", 0, 4, { vertical: true, props: { voltage: volts } });
      b.wire([0, 6], [0, 8]);
      b.add("ground", 0, 8);
      b.add("switch", 4, 2, { label: "K" });
      b.wire([0, 2], [2, 2]);
      b.wire([6, 2], [10, 2]);
      if (pullDown) {
        b.add("resistor", 10, 4, { vertical: true, props: { resistance: 10_000 } });
        b.wire([10, 6], [10, 8], [0, 8]);
      }
      b.add("logic_probe", 14, 2, { label: "L" });
      b.wire([10, 2], [12, 2]);
    });
  const probe = (c: Circuit) => ok(simulateMixed(c)).components[idOf(c, "L")].logic;

  it("reads the voltage of the node as a logic level", () => {
    const c = switchCircuit(5);
    expect(probe(c)).toBe(0);
    expect(probe(setProp(c, idOf(c, "K"), "closed", true))).toBe(1);
  });

  it("an input left floating behind an open switch is unknown, with a warning", () => {
    const c = switchCircuit(5, false);
    const r = ok(simulateMixed(c));
    expect(r.components[idOf(c, "L")].logic).toBe("X");
    expect(codes(r)).toContain("bridge-floating");
    expect(probe(setProp(c, idOf(c, "K"), "closed", true))).toBe(1);
  });

  it("warns when a logic input gets more than 5 V", () => {
    const c = setProp(switchCircuit(12), idOf(switchCircuit(12), "K"), "closed", true);
    expect(codes(ok(simulateMixed(c)))).toContain("bridge-overvoltage");
  });
});

describe("NE555 with logic", () => {
  // NE555 غير مستقر بتغذية 5 V (R1 = 10 kΩ، R2 = 68 kΩ، C = 10 µF ⇒ حوالي 1 Hz)، كما في timer555.test.ts.
  // مخرجه يقود ساعة قلاب T (T = 1 من المدخل IN)، و Q على مبيّن.
  function astable(b: Builder, resetFromLogic: boolean) {
    b.add("dc_source", -14, 0, { vertical: true, props: { voltage: 5 } });
    b.add("timer555", 0, 0, { label: "U1" });
    b.wire([-14, -2], [-14, -8], [6, -8]);
    b.wire([-14, 2], [-14, 14], [12, 14]);
    b.wire([0, -4], [0, -8]);
    b.wire([0, 4], [0, 14]);
    if (resetFromLogic) {
      // RST من مدخل منطقي EN بدل VCC.
      b.add("logic_input", 10, 4, { label: "EN" });
      b.wire([4, 0], [6, 0], [6, 2], [12, 2], [12, 4]);
    } else {
      b.wire([4, 0], [6, 0], [6, -8]);
    }
    b.add("resistor", -8, -5, { vertical: true, props: { resistance: 10_000 } });
    b.wire([-8, -8], [-8, -7]);
    b.wire([-8, -3], [-8, 2], [-4, 2]);
    b.add("resistor", -8, 5, { vertical: true, props: { resistance: 68_000 } });
    b.wire([-8, 2], [-8, 3]);
    b.wire([-8, 7], [-6, 7]);
    b.wire([-6, 7], [-6, -2], [-4, -2]);
    b.wire([-6, 0], [-4, 0]);
    b.add("capacitor", -6, 10, { vertical: true, props: { capacitance: 10e-6 } });
    b.wire([-6, 7], [-6, 8]);
    b.wire([-6, 12], [-6, 14]);
  }
  const divider = (resetFromLogic = false) =>
    buildCircuit((b) => {
      astable(b, resetFromLogic);
      b.add("t_flipflop", 16, 0, { label: "B" });
      // OUT → C (يقطع سلك RST دون أن يتصل به).
      b.wire([4, -2], [8, -2], [8, 1], [13, 1]);
      b.add("logic_input", 9, -5, { label: "T", props: { high: true } });
      b.wire([11, -5], [11, -1], [13, -1]);
      b.add("logic_probe", 23, -1, { label: "Q" });
      b.wire([19, -1], [21, -1]);
    });

  function run(c: Circuit, seconds: number, start: MixedState = EMPTY_MIXED_STATE) {
    let state = start;
    const samples: { out: number; q: string }[] = [];
    for (let i = 1; i <= Math.round(seconds / 1e-3); i++) {
      const r = ok(simulateMixed(c, state, i * 1e-3, 1e-3));
      state = r.state;
      samples.push({ out: r.components[idOf(c, "U1")].voltage, q: String(r.components[idOf(c, "Q")].logic) });
    }
    return { samples, state };
  }
  const rises = (values: boolean[]) => values.filter((v, i) => i > 0 && v && !values[i - 1]).length;

  it("a 555 clock drives a T flip-flop, which divides the frequency by 2", () => {
    const c = divider();
    expect(codes(ok(simulateMixed(c, EMPTY_MIXED_STATE, 1e-3, 1e-3)))).toEqual([]);
    const { samples } = run(c, 6);
    const outRises = rises(samples.map((s) => s.out >= 2));
    const qRises = rises(samples.map((s) => s.q === "1"));
    expect(outRises).toBeGreaterThanOrEqual(5);
    // Q يبدأ بـ 0 ويتبدل عند كل جبهة: يصعد في الجبهات 1 و 3 و 5...
    expect(qRises).toBe(Math.ceil(outRises / 2));
    // Q يتغير فقط عند جبهة صاعدة لمخرج المؤقت.
    samples.forEach((s, i) => {
      if (i > 0 && s.q !== samples[i - 1].q) expect(samples[i - 1].out < 2 && s.out >= 2).toBe(true);
    });
    // 6 ثوانٍ محاكاة بخطوات 1 ms: أطول من المهلة الافتراضية عند تشغيل كل الاختبارات معًا.
  }, 30_000);

  it("a logic input on RST turns the 555 oscillator off and on", () => {
    const c = divider(true);
    const off = run(c, 2);
    expect(off.samples.every((s) => s.out < 0.01)).toBe(true);
    const on = run(setProp(c, idOf(c, "EN"), "high", true), 3, off.state);
    expect(rises(on.samples.map((s) => s.out >= 2))).toBeGreaterThanOrEqual(2);
  });
});

it("gives the same result as the DC engine for a purely electrical circuit", () => {
  const c = getTemplate("voltage-divider")!.circuit;
  const direct = simulate(c) as SimulationOk;
  const mixed = ok(simulateMixed(c));
  for (const comp of c.components) expect(mixed.components[comp.id].voltage).toBeCloseTo(direct.components[comp.id].voltage, 9);
});
