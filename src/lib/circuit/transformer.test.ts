import { describe, expect, it } from "vitest";
import type { PropValue } from "./model";
import { EMPTY_DC_STATE, simulate, type DcState, type SimulationOk } from "./simulate";
import { buildCircuit, type Builder } from "./templates/build";
import type { Circuit } from "./model";

// نموذج كاب: m = 0.1، Rs = 0.2 Ω، Xs = 0.3 Ω (مرجعة إلى الثانوي)، Rf = 20 kΩ، Xm = 10 kΩ (في الأولي).
// القيم المتوقعة من حساب المتجهات (أعداد عقدية) عند 50 Hz.

const F = 50;
const T = 1 / F;
const idOf = (c: Circuit, label: string) => c.components.find((x) => x.label === label)!.id;

function run(circuit: Circuit, periods: number, stepsPerPeriod = 400, start: DcState = EMPTY_DC_STATE) {
  let state = start;
  let last!: SimulationOk;
  for (let i = 0; i < periods * stepsPerPeriod; i++) {
    const r = simulate(circuit, { state, dt: T / stepsPerPeriod });
    if (!r.ok) throw new Error(r.errors[0].message);
    state = r.state;
    last = r;
  }
  return last;
}

// المولد G عمودي في (0,4): (0,2) و (0,6). المحول TR في (10,4): P1 (7,2)، P2 (7,6)، S1 (13,2)، S2 (13,6).
// load: ما يوضع بين S1 و S2 (عمودي في (17,4)).
function circuit(u1: number, load?: (b: Builder) => void, props?: Record<string, PropValue>) {
  return buildCircuit((b) => {
    b.add("ac_source", 0, 4, { vertical: true, label: "G", props: { voltage: u1, frequency: F } });
    b.add("transformer", 10, 4, { label: "TR", props });
    load?.(b);
    b.wire([0, 2], [7, 2]);
    b.wire([0, 6], [7, 6]);
    if (load) {
      b.wire([13, 2], [17, 2]);
      b.wire([13, 6], [17, 6]);
    }
  });
}
const resistorLoad = (r: number) => (b: Builder) => b.add("resistor", 17, 4, { vertical: true, label: "RL", props: { resistance: r } });
const shortCircuit = (b: Builder) => b.add("ammeter", 17, 4, { vertical: true, label: "A2" });
const tr = (r: SimulationOk, c: Circuit) => r.components[idOf(c, "TR")].transformer!;

describe("transformer (Kapp model)", () => {
  it("ideal (no losses, no leakage): U2 = m × U1 and I1 = m × I2", () => {
    const c = circuit(230, resistorLoad(10), { rs: 0, xs: 0, rf: 0, xm: 0 });
    const t = tr(run(c, 3), c);
    expect(t.u2).toBeCloseTo(23, 2);
    expect(t.i2).toBeCloseTo(2.3, 3);
    expect(t.i1).toBeCloseTo(0.23, 4);
    expect(t.p1).toBeCloseTo(t.p2, 2);
  });

  it("no-load test: U20 = m × U1, P10 = U1² / Rf (iron losses), I10 = U1 √(1/Rf² + 1/Xm²)", () => {
    const c = circuit(230);
    const t = tr(run(c, 6), c);
    expect(t.u2).toBeCloseTo(23, 2);
    expect(t.p1).toBeCloseTo(230 ** 2 / 20_000, 2);
    expect(t.i1).toBeCloseTo(230 * Math.sqrt(1 / 4e8 + 1 / 1e8), 4);
    expect(t.u2 / t.u1).toBeCloseTo(0.1, 4);
  });

  it("short-circuit test: I2cc = m U1cc / Zs and P1cc ≈ Rs I2cc² (Joule losses)", () => {
    const c = circuit(20, shortCircuit);
    const t = tr(run(c, 10), c);
    const i2cc = (0.1 * 20) / Math.hypot(0.2, 0.3);
    expect(t.i2).toBeCloseTo(i2cc, 2);
    // + الضياعات الحديدية الصغيرة جدًا بتوتر منخفض: U1cc² / Rf = 0.02 W.
    expect(t.p1).toBeCloseTo(0.2 * i2cc ** 2 + 20 ** 2 / 20_000, 1);
  });

  it("on a resistive load: voltage drop and efficiency η = P2 / P1", () => {
    // E2 = 23 V، Z = (0.2 + 4) + j 0.3 ⇒ I2 = 23 / 4.2107 = 5.462 A، U2 = 4 × I2 = 21.85 V.
    const c = circuit(230, resistorLoad(4));
    const t = tr(run(c, 6), c);
    const i2 = 23 / Math.hypot(4.2, 0.3);
    expect(t.i2).toBeCloseTo(i2, 2);
    expect(t.u2).toBeCloseTo(4 * i2, 1);
    const p2 = 4 * i2 ** 2;
    const p1 = p2 + 0.2 * i2 ** 2 + 230 ** 2 / 20_000;
    expect(t.p2).toBeCloseTo(p2, 0);
    expect(t.p2 / t.p1).toBeCloseTo(p2 / p1, 2);
  });

  it("warns that it does not work on DC", () => {
    const c = buildCircuit((b) => {
      b.add("dc_source", 0, 4, { vertical: true, props: { voltage: 12 } });
      b.add("transformer", 10, 4);
      b.wire([0, 2], [7, 2]);
      b.wire([0, 6], [7, 6]);
    });
    const r = simulate(c) as SimulationOk;
    expect(r.warnings.map((w) => w.code)).toContain("transformer-dc");
  });
});

describe("wattmeter on AC", () => {
  it("P = U I cos φ on an RL load (R = X = 10 Ω ⇒ cos φ = 0.707)", () => {
    // الواطمتر W في (4,2): I1 (2,2)، I2 (6,2)، U1 (3,4)، U2 (5,4). الحمولة R ثم L على التسلسل.
    const c = buildCircuit((b) => {
      b.add("ac_source", 0, 6, { vertical: true, props: { voltage: 12, frequency: F } });
      b.add("wattmeter", 4, 2, { label: "W" });
      b.add("resistor", 10, 4, { vertical: true, props: { resistance: 10 } });
      b.add("inductor", 10, 8, { vertical: true, props: { inductance: 10 / (2 * Math.PI * F) } });
      b.wire([0, 4], [0, 2], [2, 2]);
      b.wire([6, 2], [10, 2]);
      b.wire([10, 10], [0, 10], [0, 8]);
      b.wire([3, 4], [1, 4], [1, 2]);
      b.wire([5, 4], [5, 10]);
    });
    const w = run(c, 4, 2000).components[idOf(c, "W")].wattmeter!;
    expect(w.cosPhi).toBeCloseTo(Math.SQRT1_2, 2);
    expect(w.p).toBeCloseTo((144 * 10) / 200, 1);
    expect(w.s).toBeCloseTo(12 * (12 / Math.hypot(10, 10)), 1);
  });
});
