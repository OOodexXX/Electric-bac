import { describe, expect, it } from "vitest";
import { setProp, type Circuit } from "./model";
import { EMPTY_DC_STATE, simulate, type DcState, type SimulationOk } from "./simulate";
import { buildCircuit, type Builder } from "./templates/build";

// المولد المتناوب: u(t) = U √2 sin(2π f t)، و U القيمة المنتجة. أجهزة القياس على دور كامل:
// DC = القيمة المتوسطة، AC = القيمة المنتجة. الثنائيات هنا مثالية (عتبة 0 V) كما في قوانين الدرس.

const U = 12;
const F = 50;
const T = 1 / F;
const UMAX = U * Math.SQRT2;

const idOf = (c: Circuit, label: string) => c.components.find((x) => x.label === label)!.id;

// يتقدم بخطوات T / 200 ويُرجع آخر نتيجة، وكل النتائج إن طُلبت.
function run(circuit: Circuit, periods: number, start: DcState = EMPTY_DC_STATE) {
  let state = start;
  const all: SimulationOk[] = [];
  for (let i = 0; i < Math.round(periods * 200); i++) {
    const r = simulate(circuit, { state, dt: T / 200 });
    if (!r.ok) throw new Error(r.errors[0].message);
    state = r.state;
    all.push(r);
  }
  return { last: all[all.length - 1], all, state };
}
const reading = (r: SimulationOk, c: Circuit, label: string) => r.components[idOf(c, label)].reading!;

// مقياسان على الحمولة: VD (وضع DC، المتوسطة) و VA (وضع AC، المنتجة).
function meters(b: Builder, x: number, top: number, bottom: number) {
  b.add("voltmeter", x, (top + bottom) / 2, { vertical: true, label: "VD" });
  b.add("voltmeter", x + 4, (top + bottom) / 2, { vertical: true, label: "VA", props: { ac: true } });
}

describe("AC source", () => {
  // المولد G عمودي في (0,4): طرفه الأول (0,2) هو المرجع الموجب لإشارة u(t). المقاومة R ثم المقياسان.
  const sine = buildCircuit((b) => {
    b.add("ac_source", 0, 4, { vertical: true, label: "G", props: { voltage: U, frequency: F } });
    b.add("resistor", 8, 4, { vertical: true, label: "R", props: { resistance: 100 } });
    meters(b, 12, 2, 6);
    b.wire([0, 2], [16, 2]);
    b.wire([0, 6], [16, 6]);
  });

  it("follows u(t) = U √2 sin(2π f t)", () => {
    const quarter = run(sine, 0.25).last;
    expect(quarter.components[idOf(sine, "R")].voltage).toBeCloseTo(UMAX, 3);
    const threeQuarters = run(sine, 0.75).last;
    expect(threeQuarters.components[idOf(sine, "R")].voltage).toBeCloseTo(-UMAX, 3);
  });

  it("a DC meter reads its average (0 V), an AC meter its RMS value (U)", () => {
    const r = run(sine, 2).last;
    expect(reading(r, sine, "VD").value).toBeCloseTo(0, 2);
    expect(reading(r, sine, "VA").value).toBeCloseTo(U, 2);
    expect(reading(r, sine, "VA").text).toBe("AC 12 V");
  });

  it("a lamp on 12 V RMS shines as on 12 V DC, without an overload warning at the peaks", () => {
    const c = setProp(
      { ...sine, components: sine.components.map((x) => (x.label === "R" ? { ...x, kind: "lamp" as const, props: { ratedVoltage: 12, ratedPower: 5 } } : x)) },
      idOf(sine, "G"),
      "voltage",
      U,
    );
    const { last, all } = run(c, 2);
    expect(last.components[idOf(c, "R")].brightness).toBeCloseTo(1, 2);
    expect(all.slice(200).every((r) => !r.warnings.some((w) => w.code === "lamp-overload"))).toBe(true);
  });
});

describe("rectifiers (ideal diodes)", () => {
  const ideal = { threshold: 0 };

  it("half-wave: Umoy = Umax / π and Ueff = Umax / 2", () => {
    const c = buildCircuit((b) => {
      b.add("ac_source", 0, 4, { vertical: true, props: { voltage: U, frequency: F } });
      b.add("diode", 4, 2, { label: "D", props: ideal });
      b.add("resistor", 8, 4, { vertical: true, label: "R", props: { resistance: 100 } });
      meters(b, 12, 2, 6);
      b.wire([0, 2], [2, 2]);
      b.wire([6, 2], [16, 2]);
      b.wire([0, 6], [16, 6]);
    });
    const r = run(c, 3).last;
    expect(reading(r, c, "VD").value).toBeCloseTo(UMAX / Math.PI, 1);
    expect(reading(r, c, "VA").value).toBeCloseTo(UMAX / 2, 1);
  });

  // جسر غريتز: نفس تركيب اختبار الجسر في diodes.test.ts، بمولد متناوب.
  function bridge(capacitance?: number) {
    return buildCircuit((b) => {
      b.add("ac_source", 0, 6, { vertical: true, props: { voltage: U, frequency: F } });
      b.add("diode", 8, 2, { props: ideal });
      b.add("diode", 8, 6, { reversed: true, props: ideal });
      b.add("diode", 8, 10, { props: ideal });
      b.add("diode", 8, 14, { reversed: true, props: ideal });
      // S+ = العمود x = 12، S− = العمود x = 14. الحمولة R والمقياسان بين S+ (أسفل) و S− (أعلى)، مُدارة لتقرأ موجبًا.
      b.add("resistor", 18, 8, { vertical: true, label: "R", props: { resistance: 100 } });
      b.add("voltmeter", 22, 8, { vertical: true, reversed: true, label: "VD" });
      b.add("voltmeter", 26, 8, { vertical: true, reversed: true, label: "VA", props: { ac: true } });
      if (capacitance) b.add("capacitor", 30, 8, { vertical: true, reversed: true, label: "C", props: { capacitance } });
      const right = capacitance ? 30 : 26;
      b.wire([6, 2], [6, 6]);
      b.wire([6, 10], [6, 14]);
      b.wire([0, 4], [6, 4]);
      b.wire([0, 8], [0, 12], [6, 12]);
      b.wire([10, 2], [12, 2], [12, 10], [10, 10]);
      b.wire([10, 6], [14, 6], [14, 14], [10, 14]);
      b.wire([14, 6], [right, 6]);
      b.wire([12, 10], [right, 10]);
    });
  }

  it("Graetz bridge: Umoy = 2 Umax / π and Ueff = Umax / √2 = U", () => {
    const c = bridge();
    const r = run(c, 3).last;
    expect(reading(r, c, "VD").value).toBeCloseTo((2 * UMAX) / Math.PI, 1);
    expect(reading(r, c, "VA").value).toBeCloseTo(U, 1);
  });

  it("a filter capacitor keeps the output near Umax, with a ripple ΔU ≈ I / (2 f C)", () => {
    const c = bridge(1000e-6);
    const { all } = run(c, 12);
    const lastPeriod = all.slice(-200).map((r) => r.components[idOf(c, "C")].voltage);
    const max = Math.max(...lastPeriod);
    const min = Math.min(...lastPeriod);
    expect(max).toBeCloseTo(UMAX, 1);
    // I ≈ Umax / R ≈ 0.17 A ⇒ ΔU ≈ 0.17 / (2 × 50 × 1 mF) ≈ 1.7 V.
    expect(max - min).toBeGreaterThan(1.2);
    expect(max - min).toBeLessThan(1.9);
  });
});

describe("oscilloscope", () => {
  it("shows each channel's voltage relative to its ground terminal, and nothing on an unconnected channel", () => {
    const c = buildCircuit((b) => {
      b.add("ac_source", 0, 4, { vertical: true, props: { voltage: U, frequency: F } });
      b.add("resistor", 8, 4, { vertical: true, props: { resistance: 100 } });
      // Y1 (9,1)، Y2 (9,3)، ⏚ (12,5).
      b.add("oscilloscope", 12, 2, { label: "Osc" });
      b.wire([0, 2], [8, 2]);
      b.wire([0, 6], [12, 6], [12, 5]);
      b.wire([8, 2], [8, 1], [9, 1]);
    });
    const r = run(c, 0.25).last;
    const scope = r.components[idOf(c, "Osc")].scope!;
    expect(scope.y1).toBeCloseTo(UMAX, 3);
    expect(scope.y2).toBeNull();
  });
});

describe("three-phase source", () => {
  // المنبع في (2,6): L1 (5,3)، L2 (5,5)، L3 (5,7)، N (5,9). ثلاث مقاومات من كل طور إلى الحيادي.
  const c = buildCircuit((b) => {
    b.add("three_phase_source", 2, 6, { props: { voltage: 230, frequency: F } });
    b.add("resistor", 12, 15, { vertical: true, label: "R1", props: { resistance: 100 } });
    b.add("resistor", 16, 15, { vertical: true, label: "R2", props: { resistance: 100 } });
    b.add("resistor", 20, 15, { vertical: true, label: "R3", props: { resistance: 100 } });
    b.wire([5, 3], [12, 3], [12, 13]);
    b.wire([5, 5], [16, 5], [16, 13]);
    b.wire([5, 7], [20, 7], [20, 13]);
    b.wire([5, 9], [5, 19], [20, 19]);
    b.wire([12, 17], [12, 19]);
    b.wire([16, 17], [16, 19]);
    b.wire([20, 17], [20, 19]);
  });
  const v = (r: SimulationOk, label: string) => r.components[idOf(c, label)].voltage;

  it("gives three voltages 120° apart in the direct order 1, 2, 3, summing to zero at every instant", () => {
    const { all } = run(c, 1);
    // بقايا أقل من 1 mV من مقاومة الأسلاك الحسابية.
    for (const r of all) expect(Math.abs(v(r, "R1") + v(r, "R2") + v(r, "R3"))).toBeLessThan(1e-3);
    // v1 أعظمي عند T/4، و v2 عند T/4 + T/3، و v3 عند T/4 + 2T/3.
    const at = (fraction: number) => all[Math.round(fraction * 200) - 1];
    expect(v(at(1 / 4), "R1")).toBeCloseTo(230 * Math.SQRT2, 2);
    // T/3 لا يقع على خطوة تمامًا (116.67 خطوة): نقرأ على بعد 0.6° من القمة.
    expect(v(at(1 / 4 + 1 / 3), "R2")).toBeCloseTo(230 * Math.SQRT2, 1);
    expect(v(at(1 / 4 + 2 / 3), "R3")).toBeCloseTo(230 * Math.SQRT2, 1);
  });
});

describe("Fresnel phasors of AC meters (fundamental over the last period)", () => {
  // فرق طورين بالدرجات في ]−180°، 180°].
  const diff = (a: number, b: number) => ((((a - b + 180) % 360) + 360) % 360) - 180;

  it("three-phase: V1 at 0°, V2 at −120°, V3 at +120° (−240°), and U12 = √3 V leads V1 by 30°", () => {
    const c = buildCircuit((b) => {
      b.add("three_phase_source", 2, 6, { props: { voltage: 230, frequency: F } });
      for (const [label, x] of [["V1", 12], ["V2", 16], ["V3", 20], ["U12", 26]] as const) {
        b.add("voltmeter", x, 13, { vertical: true, label, props: { ac: true } });
      }
      b.wire([5, 3], [26, 3]);
      b.wire([5, 5], [28, 5]);
      b.wire([5, 7], [20, 7]);
      b.wire([5, 9], [5, 19], [20, 19]);
      b.wire([12, 3], [12, 11]);
      b.wire([16, 5], [16, 11]);
      b.wire([20, 7], [20, 11]);
      b.wire([26, 3], [26, 11]);
      b.wire([26, 15], [28, 15], [28, 5]);
      for (const x of [12, 16, 20]) b.wire([x, 15], [x, 19]);
    });
    const r = run(c, 2).last;
    const p = (label: string) => r.components[idOf(c, label)].phasor!;
    for (const v of ["V1", "V2", "V3"]) expect(p(v).rms).toBeCloseTo(230, 1);
    expect(p("V1").phase).toBeCloseTo(0, 1);
    expect(diff(p("V2").phase, p("V1").phase)).toBeCloseTo(-120, 1);
    expect(diff(p("V3").phase, p("V2").phase)).toBeCloseTo(-120, 1);
    expect(p("U12").rms).toBeCloseTo(230 * Math.sqrt(3), 1);
    expect(diff(p("U12").phase, p("V1").phase)).toBeCloseTo(30, 1);
  });

  // طور المولد 0° (أصل الزمن). الفولطمتر V على الوشيعة.
  it("RL: the current lags the source by φ = arctan(Lω / R), and uL leads i by 90°", () => {
    const R = 100;
    const L = R / (2 * Math.PI * F); // Lω = R ⇒ φ = 45°
    const c = buildCircuit((b) => {
      b.add("ac_source", 0, 4, { vertical: true, label: "G", props: { voltage: U, frequency: F } });
      b.add("ammeter", 4, 2, { label: "A", props: { ac: true } });
      b.add("resistor", 10, 2, { label: "R", props: { resistance: R } });
      b.add("inductor", 14, 4, { vertical: true, label: "L", props: { inductance: L } });
      b.add("voltmeter", 18, 4, { vertical: true, label: "V", props: { ac: true } });
      b.wire([0, 2], [2, 2]);
      b.wire([6, 2], [8, 2]);
      b.wire([12, 2], [18, 2]);
      b.wire([0, 6], [18, 6]);
    });
    let state = EMPTY_DC_STATE;
    let last!: SimulationOk;
    for (let i = 0; i < 6 * 1000; i++) {
      const r = simulate(c, { state, dt: T / 1000 });
      if (!r.ok) throw new Error(r.errors[0].message);
      state = r.state;
      last = r;
    }
    const v = last.components[idOf(c, "V")].phasor!;
    const i = last.components[idOf(c, "A")].phasor!;
    expect(i.rms).toBeCloseTo(U / (R * Math.SQRT2), 3);
    expect(v.rms).toBeCloseTo(U / Math.SQRT2, 1);
    // أويلر العكسية تزيح الطور قليلًا (أقل من 0.5° عند T/1000).
    expect(Math.abs(i.phase + 45)).toBeLessThan(0.5);
    expect(Math.abs(diff(v.phase, i.phase) - 90)).toBeLessThan(0.5);
  });

  it("has no phasor before the first full period", () => {
    const c = buildCircuit((b) => {
      b.add("ac_source", 0, 4, { vertical: true, props: { voltage: U, frequency: F } });
      b.add("voltmeter", 8, 4, { vertical: true, label: "V", props: { ac: true } });
      b.wire([0, 2], [8, 2]);
      b.wire([0, 6], [8, 6]);
    });
    expect(run(c, 0.5).last.components[idOf(c, "V")].phasor).toBeUndefined();
    expect(run(c, 1).last.components[idOf(c, "V")].phasor).toBeDefined();
  });
});

describe("wattmeter on AC: φ and Q from the phasors", () => {
  // المولد G عمودي في (0,4)، W في (4,2): I1 (2,2) I2 (6,2) U1 (3,4) U2 (5,4)، ثم R و X على التسلسل.
  const R = 100;
  const omega = 2 * Math.PI * F;
  const load = (kind: "inductor" | "capacitor") =>
    buildCircuit((b) => {
      b.add("ac_source", 0, 4, { vertical: true, props: { voltage: U, frequency: F } });
      b.add("wattmeter", 4, 2, { label: "W" });
      b.add("resistor", 8, 2, { props: { resistance: R } });
      // X = R ⇒ |φ| = 45°.
      b.add(kind, 12, 4, { vertical: true, props: kind === "inductor" ? { inductance: R / omega } : { capacitance: 1 / (R * omega) } });
      b.wire([0, 2], [2, 2]);
      b.wire([3, 4], [1, 4], [1, 2]);
      b.wire([5, 4], [5, 6]);
      b.wire([10, 2], [12, 2]);
      b.wire([0, 6], [12, 6]);
    });
  const measure = (c: Circuit) => {
    let state = EMPTY_DC_STATE;
    let last!: SimulationOk;
    for (let i = 0; i < 6 * 1000; i++) {
      const r = simulate(c, { state, dt: T / 1000 });
      if (!r.ok) throw new Error(r.errors[0].message);
      state = r.state;
      last = r;
    }
    return last.components[idOf(c, "W")].wattmeter!;
  };
  const i = U / (R * Math.SQRT2);

  it("inductive load: φ ≈ +45° and Q = U I sin φ > 0", () => {
    const w = measure(load("inductor"));
    expect(Math.abs(w.phi! - 45)).toBeLessThan(0.5);
    expect(Math.abs(w.q! - U * i * Math.SQRT1_2)).toBeLessThan(0.01 * U * i);
  });

  it("capacitive load: φ ≈ −45° and Q < 0", () => {
    const w = measure(load("capacitor"));
    expect(Math.abs(w.phi! + 45)).toBeLessThan(0.5);
    expect(Math.abs(w.q! + U * i * Math.SQRT1_2)).toBeLessThan(0.01 * U * i);
  });
});
