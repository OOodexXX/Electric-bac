import { describe, expect, it } from "vitest";
import type { ComponentKind } from "./catalog";
import { setProp, type Circuit, type PropValue } from "./model";
import { EMPTY_DC_STATE, simulate, type DcState, type SimulationOk } from "./simulate";
import { buildCircuit } from "./templates/build";

// النماذج المثالية: NPN (β، VBE = 0.7 V، VCEsat = 0.2 V)، دارلنغتون (β1 × β2، VBE = 1.4 V)،
// MOSFET (عتبة Vth، RDSon)، والمرحل (يُغلق عند 75 % من شدته الاسمية، ويُفتح تحت 25 %).

const ok = (r: ReturnType<typeof simulate>): SimulationOk => {
  if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("\n"));
  return r;
};
const idOf = (c: Circuit, label: string) => c.components.find((x) => x.label === label)!.id;
const codes = (r: SimulationOk) => r.warnings.map((w) => w.code);

// تركيب الباعث المشترك: EB — RB — القاعدة (أو البوابة)، VCC — RC — المجمع (أو المصرف)، الباعث بالأرضي.
// الترانزستور T في (12,6): التحكم (10,6)، C/D (13,4)، E/S (13,8).
function commonEmitter(kind: ComponentKind, opts: { eb: number; rb: number; rc: number; vcc?: number; props?: Record<string, PropValue> }) {
  return buildCircuit((b) => {
    b.add(kind, 12, 6, { label: "T", props: opts.props });
    b.add("resistor", 13, 1, { vertical: true, label: "RC", props: { resistance: opts.rc } });
    b.add("resistor", 6, 6, { label: "RB", props: { resistance: opts.rb } });
    b.add("dc_source", 20, 6, { vertical: true, label: "VCC", props: { voltage: opts.vcc ?? 12 } });
    b.add("dc_source", 2, 10, { vertical: true, label: "EB", props: { voltage: opts.eb } });
    b.add("ground", 8, 12);
    b.wire([13, 3], [13, 4]);
    b.wire([20, 4], [20, -1], [13, -1]);
    b.wire([8, 6], [10, 6]);
    b.wire([2, 8], [2, 6], [4, 6]);
    b.wire([13, 8], [13, 12]);
    b.wire([2, 12], [20, 12], [20, 8]);
  });
}
const transistorOf = (c: Circuit) => ok(simulate(c)).components[idOf(c, "T")];

describe("NPN transistor", () => {
  it("blocked: no base current ⇒ IC = 0 and VCE = VCC", () => {
    const t = transistorOf(commonEmitter("npn", { eb: 0, rb: 43_000, rc: 470 }));
    expect(t.transistor).toMatchObject({ mode: "off", ib: 0, ic: 0 });
    expect(t.transistor!.vce).toBeCloseTo(12, 3);
  });

  it("linear: IB = (EB − 0.7) / RB and IC = β × IB", () => {
    // IB = 4.3 / 43 k = 0.1 mA ⇒ IC = 10 mA ⇒ VCE = 12 − 0.01 × 470 = 7.3 V.
    const t = transistorOf(commonEmitter("npn", { eb: 5, rb: 43_000, rc: 470 }));
    expect(t.transistor!.mode).toBe("active");
    expect(t.transistor!.ib).toBeCloseTo(1e-4, 8);
    expect(t.transistor!.ic).toBeCloseTo(1e-2, 6);
    expect(t.transistor!.vbe).toBeCloseTo(0.7, 3);
    expect(t.transistor!.vce).toBeCloseTo(7.3, 3);
  });

  it("saturated when IB > IC / β: VCE = 0.2 V and IC = (VCC − 0.2) / RC", () => {
    // IC لا يتجاوز (12 − 0.2) / 2.2 k = 5.36 mA، و β × IB = 10 mA أكبر منه.
    const t = transistorOf(commonEmitter("npn", { eb: 5, rb: 43_000, rc: 2200 }));
    expect(t.transistor!.mode).toBe("saturated");
    expect(t.transistor!.vce).toBeCloseTo(0.2, 3);
    expect(t.transistor!.ic).toBeCloseTo(11.8 / 2200, 6);
    expect(t.transistor!.ib * 100).toBeGreaterThan(t.transistor!.ic);
  });

  it("stays linear when IB is just below IC_sat / β", () => {
    // RB = 100 kΩ ⇒ IB = 43 µA < 5.36 mA / 100 ⇒ IC = 4.3 mA ⇒ VCE = 12 − 4.3 m × 2.2 k = 2.54 V.
    const t = transistorOf(commonEmitter("npn", { eb: 5, rb: 100_000, rc: 2200 }));
    expect(t.transistor!.mode).toBe("active");
    expect(t.transistor!.ic).toBeCloseTo(4.3e-3, 7);
    expect(t.transistor!.vce).toBeCloseTo(2.54, 3);
  });

  it("uses the β set on the element", () => {
    const t = transistorOf(commonEmitter("npn", { eb: 5, rb: 43_000, rc: 100, props: { beta: 200 } }));
    expect(t.transistor!.ic).toBeCloseTo(2e-2, 6);
  });

  it("warns when the base is not connected", () => {
    const c = buildCircuit((b) => {
      b.add("npn", 12, 6, { label: "T" });
      b.add("resistor", 13, 1, { vertical: true, props: { resistance: 470 } });
      b.add("dc_source", 20, 6, { vertical: true });
      b.wire([13, 3], [13, 4]);
      b.wire([20, 4], [20, -1], [13, -1]);
      b.wire([13, 8], [13, 12], [20, 12], [20, 8]);
    });
    const r = ok(simulate(c));
    expect(codes(r)).toContain("control-floating");
    expect(r.components[idOf(c, "T")].transistor!.mode).toBe("off");
  });
});

describe("Darlington", () => {
  it("β = β1 × β2 and VBE = 2 × 0.7 V", () => {
    // IB = (5 − 1.4) / 1 MΩ = 3.6 µA ⇒ IC = 10⁴ × 3.6 µA = 36 mA ⇒ VCE = 12 − 3.6 = 8.4 V.
    const t = transistorOf(commonEmitter("darlington", { eb: 5, rb: 1e6, rc: 100 }));
    expect(t.transistor!.mode).toBe("active");
    expect(t.transistor!.vbe).toBeCloseTo(1.4, 3);
    expect(t.transistor!.ic).toBeCloseTo(0.036, 6);
    expect(t.transistor!.vce).toBeCloseTo(8.4, 3);
  });

  it("amplifies far more than a single NPN for the same base resistor", () => {
    const single = transistorOf(commonEmitter("npn", { eb: 5, rb: 1e6, rc: 100 }));
    const pair = transistorOf(commonEmitter("darlington", { eb: 5, rb: 1e6, rc: 100 }));
    expect(pair.transistor!.ic / single.transistor!.ic).toBeGreaterThan(50);
  });
});

describe("N-channel MOSFET", () => {
  it("VGS > Vth: conducts like a closed switch of RDSon, with no gate current", () => {
    // ID = 12 / (100 + 0.1).
    const c = commonEmitter("nmos", { eb: 5, rb: 10_000, rc: 100 });
    const r = ok(simulate(c));
    const t = r.components[idOf(c, "T")];
    expect(t.mosfet!.mode).toBe("on");
    // الفرق الصغير جدًا يأتي من مقاومة الأسلاك الحسابية (1e-4 Ω لكل سلك).
    expect(t.mosfet!.id).toBeCloseTo(12 / 100.1, 5);
    expect(t.mosfet!.vgs).toBeCloseTo(5, 4);
    expect(r.components[idOf(c, "RB")].current).toBe(0);
  });

  it("VGS < Vth: blocked", () => {
    const t = transistorOf(commonEmitter("nmos", { eb: 1, rb: 10_000, rc: 100 }));
    expect(t.mosfet).toMatchObject({ mode: "off", id: 0 });
    expect(t.mosfet!.vds).toBeCloseTo(12, 3);
  });
});

describe("relay", () => {
  // دارة الوشيعة: E — Rs — A1 … A2. دارة التماس: E2 — المصباح H — 13 … 14.
  // المرحل في (12,6): A1 (9,5)، A2 (9,7)، 13 (15,5)، 14 (15,7).
  const relayCircuit = (rs: number) =>
    buildCircuit((b) => {
      b.add("relay", 12, 6, { label: "KA" });
      b.add("resistor", 5, 4, { label: "Rs", props: { resistance: rs } });
      b.add("dc_source", 0, 6, { vertical: true, props: { voltage: 12 } });
      b.add("lamp", 20, 4, { label: "H" });
      b.add("dc_source", 26, 6, { vertical: true, props: { voltage: 12 } });
      b.wire([0, 4], [3, 4]);
      b.wire([7, 4], [9, 4], [9, 5]);
      b.wire([9, 7], [9, 8], [0, 8]);
      b.wire([15, 5], [15, 4], [18, 4]);
      b.wire([22, 4], [26, 4]);
      b.wire([15, 7], [15, 8], [26, 8]);
    });
  const step = (c: Circuit, state: DcState) => ok(simulate(c, { state, dt: 1e-3 }));

  it("closes its contact at the rated coil current and lights the lamp", () => {
    // 12 V / 400 Ω = 30 mA ≥ 75 % من 30 mA.
    const c = relayCircuit(1);
    const r = step(c, EMPTY_DC_STATE);
    expect(r.components[idOf(c, "KA")].relay!.closed).toBe(true);
    expect(r.components[idOf(c, "KA")].current).toBeCloseTo(12 / 401, 6);
    expect(r.components[idOf(c, "H")].brightness).toBeCloseTo(1, 3);
  });

  it("stays open with too little coil current", () => {
    // 12 / (400 + 1600) = 6 mA < 7.5 mA (25 %).
    const c = relayCircuit(1600);
    const r = step(c, EMPTY_DC_STATE);
    expect(r.components[idOf(c, "KA")].relay!.closed).toBe(false);
    expect(r.components[idOf(c, "H")].current).toBe(0);
  });

  it("has hysteresis: 15 mA keeps it in whatever state it was in", () => {
    // 12 / (400 + 400) = 15 mA، بين 7.5 mA (الفتح) و 22.5 mA (الإغلاق).
    const c = relayCircuit(1);
    const closed = step(c, EMPTY_DC_STATE);
    const half = setProp(c, idOf(c, "Rs"), "resistance", 400);
    expect(step(half, closed.state).components[idOf(c, "KA")].relay!.closed).toBe(true);
    expect(step(half, EMPTY_DC_STATE).components[idOf(c, "KA")].relay!.closed).toBe(false);
  });
});

describe("transistor driving a relay", () => {
  it("a saturated NPN energises the coil; blocked, it releases it", () => {
    // المرحل بدل RC: VCC — الوشيعة — المجمع. IB = 4.3 / 10 k = 0.43 mA ⇒ مشبع (IC ≈ 29.5 mA).
    const circuit = (eb: number) =>
      buildCircuit((b) => {
        b.add("npn", 12, 6, { label: "T" });
        b.add("relay", 16, 0, { label: "KA" });
        b.add("resistor", 6, 6, { label: "RB", props: { resistance: 10_000 } });
        b.add("dc_source", 2, 10, { vertical: true, label: "EB", props: { voltage: eb } });
        b.add("dc_source", 24, 6, { vertical: true, label: "VCC", props: { voltage: 12 } });
        b.add("ground", 8, 12);
        // A1 (13,-1) من VCC، A2 (13,1) إلى المجمع (13,4). التماس 13 (19,-1) و 14 (19,1) غير مستعمل هنا.
        b.wire([24, 4], [24, -3], [13, -3], [13, -1]);
        b.wire([13, 1], [13, 4]);
        b.wire([8, 6], [10, 6]);
        b.wire([2, 8], [2, 6], [4, 6]);
        b.wire([13, 8], [13, 12]);
        b.wire([2, 12], [24, 12], [24, 8]);
      });
    const on = ok(simulate(circuit(5), { state: EMPTY_DC_STATE, dt: 1e-3 }));
    const c = circuit(5);
    expect(on.components[idOf(c, "T")].transistor!.mode).toBe("saturated");
    expect(on.components[idOf(c, "KA")].relay!.closed).toBe(true);
    const off = ok(simulate(circuit(0), { state: on.state, dt: 1e-3 }));
    expect(off.components[idOf(c, "KA")].relay!.closed).toBe(false);
  });
});
