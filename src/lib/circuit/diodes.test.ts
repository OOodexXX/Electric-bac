import { describe, expect, it } from "vitest";
import type { ComponentKind } from "./catalog";
import { EMPTY_MIXED_STATE, simulateMixed, type MixedOk } from "./mixed";
import { setProp, type Circuit, type PropValue } from "./model";
import { EMPTY_DC_STATE, simulate, type DcState, type SimulationOk } from "./simulate";
import { buildCircuit, type Builder } from "./templates/build";

// النموذج المثالي بالحالات: الثنائي المار توتره العتبة (0.7 V)، والمحصور لا يمر فيه تيار.

const ok = (r: ReturnType<typeof simulate>): SimulationOk => {
  if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("\n"));
  return r;
};
const idOf = (c: Circuit, label: string) => c.components.find((x) => x.label === label)!.id;
const codes = (r: { warnings: { code: string }[] }) => r.warnings.map((w) => w.code);

type Part = { kind: ComponentKind; label: string; props?: Record<string, PropValue>; reversed?: boolean };

// حلقة واحدة: مولد E (عمودي، + في الأعلى) ثم العناصر على التسلسل في الخط العلوي، والعودة من الأسفل.
// العناصر تُوضع وتُدار قبل رسم الأسلاك: تدوير عنصر موصول يسحب أسلاكه معه.
function series(volts: number, parts: Part[]) {
  return buildCircuit((b) => {
    b.add("dc_source", 0, 4, { vertical: true, label: "E", props: { voltage: volts } });
    parts.forEach((p, i) => b.add(p.kind, 6 * i + 4, 2, { label: p.label, props: p.props, reversed: p.reversed }));
    b.wire([0, 2], [2, 2]);
    parts.forEach((_, i) => b.wire([6 * i + 6, 2], [6 * i + 8, 2]));
    const end = 6 * parts.length + 2;
    b.wire([end, 2], [end, 6], [0, 6]);
  });
}
const R = (resistance: number, label = "R"): Part => ({ kind: "resistor", label, props: { resistance } });

describe("diode", () => {
  it("forward: I = (E − 0.7) / R and U_D = 0.7 V", () => {
    const c = series(12, [{ kind: "diode", label: "D" }, R(1000)]);
    const r = ok(simulate(c));
    expect(r.components[idOf(c, "D")].current).toBeCloseTo(11.3e-3, 6);
    expect(r.components[idOf(c, "D")].voltage).toBeCloseTo(0.7, 4);
    expect(r.components[idOf(c, "D")].diode?.mode).toBe("on");
  });

  it("reverse: no current, and the whole voltage across the diode", () => {
    const c = series(12, [{ kind: "diode", label: "D", reversed: true }, R(1000)]);
    const r = ok(simulate(c));
    expect(r.components[idOf(c, "D")].current).toBe(0);
    // الثنائي مُدار: طرفه الأول (A) في جهة القطب −.
    expect(Math.abs(r.components[idOf(c, "D")].voltage)).toBeCloseTo(12, 3);
    expect(r.components[idOf(c, "R")].voltage).toBe(0);
    expect(r.components[idOf(c, "D")].diode?.mode).toBe("off");
  });

  it("two diodes in series need 2 × 0.7 V", () => {
    const c = series(12, [{ kind: "diode", label: "D1" }, { kind: "diode", label: "D2" }, R(1000)]);
    expect(ok(simulate(c)).components[idOf(c, "R")].current).toBeCloseTo(10.6e-3, 6);
  });

  it("uses the threshold set on the element (0.6 V)", () => {
    const c = series(12, [{ kind: "diode", label: "D", props: { threshold: 0.6 } }, R(1000)]);
    expect(ok(simulate(c)).components[idOf(c, "R")].current).toBeCloseTo(11.4e-3, 6);
  });

  it("diode OR: the higher source wins, the other diode blocks", () => {
    // E1 = 5 V و E2 = 3 V، كل واحد عبر ثنائي، إلى مقاومة مشتركة. المخرج 5 − 0.7 = 4.3 V.
    // E1: + (0,2) − (0,6). E2: + (0,12) − (0,16). القطبان − بالأرضي في (0,8).
    // المخرج: العمود x = 10 بين (10,2) و (10,12)، والمقاومة R منه إلى الأرضي.
    const c = buildCircuit((b) => {
      b.add("ground", 0, 8);
      b.add("dc_source", 0, 4, { vertical: true, label: "E1", props: { voltage: 5 } });
      b.add("dc_source", 0, 14, { vertical: true, label: "E2", props: { voltage: 3 } });
      b.add("diode", 4, 2, { label: "D1" });
      b.add("diode", 4, 12, { label: "D2" });
      b.add("resistor", 14, 7, { label: "R", props: { resistance: 1000 } });
      b.wire([0, 6], [0, 8]);
      b.wire([0, 16], [-2, 16], [-2, 8], [0, 8]);
      b.wire([0, 2], [2, 2]);
      b.wire([0, 12], [2, 12]);
      b.wire([6, 2], [10, 2], [10, 12], [6, 12]);
      b.wire([10, 7], [12, 7]);
      // يقطع العمود x = 10 دون أن يتصل به.
      b.wire([16, 7], [16, 9], [-2, 9]);
    });
    const r = ok(simulate(c));
    expect(r.components[idOf(c, "R")].voltage).toBeCloseTo(4.3, 3);
    expect(r.components[idOf(c, "D1")].diode?.mode).toBe("on");
    expect(r.components[idOf(c, "D2")].diode?.mode).toBe("off");
  });

  it("bridge rectifier: the load sees E − 2 × 0.7 V with the same sign whatever the source polarity", () => {
    // P = (العمود x = 6 من 2 إلى 6)، N = (العمود x = 6 من 10 إلى 14).
    // D1: P → S+، D2: N → S+، D3: S− → P، D4: S− → N. S+ = العمود x = 12، S− = العمود x = 14.
    const c = buildCircuit((b) => {
      b.add("dc_source", 0, 6, { vertical: true, label: "E", props: { voltage: 12 } });
      b.add("diode", 8, 2, { label: "D1" });
      b.add("diode", 8, 6, { label: "D3", reversed: true });
      b.add("diode", 8, 10, { label: "D2" });
      b.add("diode", 8, 14, { label: "D4", reversed: true });
      b.add("resistor", 18, 8, { vertical: true, label: "R", props: { resistance: 1000 } });
      b.wire([6, 2], [6, 6]);
      b.wire([6, 10], [6, 14]);
      b.wire([0, 4], [6, 4]);
      b.wire([0, 8], [0, 12], [6, 12]);
      b.wire([10, 2], [12, 2], [12, 10], [10, 10]);
      b.wire([10, 6], [14, 6], [14, 14], [10, 14]);
      b.wire([14, 6], [18, 6]);
      b.wire([12, 10], [18, 10]);
    });
    const load = (circuit: Circuit) => ok(simulate(circuit)).components[idOf(circuit, "R")];
    const forward = load(c);
    const backward = load(setProp(c, idOf(c, "E"), "voltage", -12));
    expect(Math.abs(forward.voltage)).toBeCloseTo(10.6, 3);
    expect(backward.voltage).toBeCloseTo(forward.voltage, 3);
    expect(codes(ok(simulate(c)))).not.toContain("diode-unstable");
  });

  it("warns when nothing limits the current", () => {
    const c = series(12, [{ kind: "diode", label: "D" }]);
    expect(codes(ok(simulate(c)))).toContain("diode-overload");
  });

  it("over time: charges a capacitor to E − 0.7, then blocks its discharge", () => {
    const c = buildCircuit((b) => {
      b.add("dc_source", 0, 4, { vertical: true, props: { voltage: 12 } });
      b.add("switch", 4, 2, { label: "K", props: { closed: true } });
      b.add("diode", 10, 2, { label: "D" });
      b.add("resistor", 16, 2, { label: "R", props: { resistance: 1000 } });
      b.add("capacitor", 20, 4, { vertical: true, label: "C", props: { capacitance: 100e-6 } });
      b.wire([0, 2], [2, 2]);
      b.wire([6, 2], [8, 2]);
      b.wire([12, 2], [14, 2]);
      b.wire([18, 2], [20, 2]);
      b.wire([20, 6], [0, 6]);
    });
    const step = (circuit: Circuit, seconds: number, start: DcState) => {
      let state = start;
      let last!: SimulationOk;
      for (let i = 0; i < Math.round(seconds / 1e-3); i++) {
        last = ok(simulate(circuit, { state, dt: 1e-3 }));
        state = last.state;
      }
      return last;
    };
    const charged = step(c, 1, EMPTY_DC_STATE);
    expect(charged.components[idOf(c, "C")].voltage).toBeCloseTo(11.3, 2);
    // نفتح K: لا مسار لتفريغ المكثفة لأن الثنائي محصور (والمولد مفصول).
    const held = step(setProp(c, idOf(c, "K"), "closed", false), 1, charged.state);
    expect(held.components[idOf(c, "C")].voltage).toBeCloseTo(11.3, 2);
    expect(held.components[idOf(c, "D")].diode?.mode).toBe("off");
  });
});

describe("LED", () => {
  it("R = (E − Vf) / I: 150 Ω from 5 V gives its rated 20 mA, fully lit", () => {
    const c = series(5, [{ kind: "led", label: "L" }, R(150)]);
    const r = ok(simulate(c));
    expect(r.components[idOf(c, "L")].current).toBeCloseTo(0.02, 6);
    expect(r.components[idOf(c, "L")].brightness).toBeCloseTo(1, 3);
    expect(codes(r)).not.toContain("led-overload");
  });

  it("warns when the protection resistor is too small", () => {
    const c = series(5, [{ kind: "led", label: "L" }, R(47)]);
    expect(codes(ok(simulate(c)))).toContain("led-overload");
  });

  it("stays dark below its 2 V threshold", () => {
    const c = series(1.5, [{ kind: "led", label: "L" }, R(150)]);
    const r = ok(simulate(c));
    expect(r.components[idOf(c, "L")].current).toBe(0);
    expect(r.components[idOf(c, "L")].brightness).toBe(0);
  });

  it("a logic output lights an LED through a resistor (mixed circuit)", () => {
    const c = buildCircuit((b) => {
      b.add("logic_input", 0, 0, { label: "IN", props: { high: true } });
      b.add("resistor", 6, 0, { label: "R", props: { resistance: 220 } });
      b.add("led", 12, 0, { label: "L" });
      b.add("ground", 16, 2);
      b.wire([2, 0], [4, 0]);
      b.wire([8, 0], [10, 0]);
      b.wire([14, 0], [16, 0], [16, 2]);
    });
    const r = simulateMixed(c, EMPTY_MIXED_STATE) as MixedOk;
    expect(r.ok).toBe(true);
    // (5 − 2) / 220 ≈ 13.6 mA، أقل من 20 mA التي يتحملها المخرج المنطقي.
    expect(r.components[idOf(c, "L")].current).toBeCloseTo(3 / 221, 4);
    expect(codes(r)).not.toContain("bridge-overload");
  });
});

describe("Zener diode", () => {
  // منظم توتر: E — R — (زينر عكسيًا ∥ حمولة RL).
  function regulator(load?: number) {
    return buildCircuit((b: Builder) => {
      b.add("dc_source", 0, 4, { vertical: true, props: { voltage: 12 } });
      b.add("resistor", 4, 2, { label: "R", props: { resistance: 1000 } });
      // عمودي ومُدار: K في الأعلى (جهة +) و A في الأسفل.
      b.add("zener", 10, 4, { vertical: true, reversed: true, label: "DZ" });
      if (load !== undefined) b.add("resistor", 14, 4, { vertical: true, label: "RL", props: { resistance: load } });
      b.wire([0, 2], [2, 2]);
      b.wire([6, 2], [14, 2]);
      b.wire([0, 6], [14, 6]);
    });
  }

  it("holds Vz = 5.1 V across it in reverse", () => {
    const c = regulator();
    const r = ok(simulate(c));
    expect(r.components[idOf(c, "DZ")].diode?.mode).toBe("breakdown");
    expect(r.components[idOf(c, "DZ")].voltage).toBeCloseTo(-5.1, 3);
    expect(r.components[idOf(c, "R")].current).toBeCloseTo(6.9e-3, 6);
  });

  it("regulates a load: I_Z = I_R − I_L", () => {
    const c = regulator(1000);
    const r = ok(simulate(c));
    expect(r.components[idOf(c, "RL")].voltage).toBeCloseTo(5.1, 3);
    expect(Math.abs(r.components[idOf(c, "DZ")].current)).toBeCloseTo(6.9e-3 - 5.1e-3, 6);
  });

  it("stops regulating when the load asks for more than R can give", () => {
    // RL = 470 Ω: سيحتاج 10.9 mA بـ 5.1 V، و R لا يعطي إلا 6.9 mA ⇒ الزينر محصور، والمجزئ يعطي 12 × 470 / 1470.
    const c = regulator(470);
    const r = ok(simulate(c));
    expect(r.components[idOf(c, "DZ")].diode?.mode).toBe("off");
    expect(r.components[idOf(c, "RL")].voltage).toBeCloseTo((12 * 470) / 1470, 3);
  });

  it("conducts forward like an ordinary diode", () => {
    const c = series(12, [{ kind: "zener", label: "DZ" }, R(1000)]);
    expect(ok(simulate(c)).components[idOf(c, "R")].current).toBeCloseTo(11.3e-3, 6);
  });
});
