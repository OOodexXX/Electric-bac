import { describe, expect, it } from "vitest";
import type { ComponentKind } from "./catalog";
import { addComponent, addWire, emptyCircuit, rotateComponent, setProp, terminalPoints, type Circuit, type Point } from "./model";
import { CONDUCTOR_RESISTANCE, simulate, solveLinear, type SimulationOk } from "./simulate";

// أداة صغيرة لبناء الدارات في الاختبارات.
function build() {
  let c: Circuit = emptyCircuit();
  const api = {
    add(kind: ComponentKind, x: number, y: number, props: Record<string, number | boolean> = {}, vertical = false) {
      c = addComponent(c, kind, { x, y });
      const id = c.components[c.components.length - 1].id;
      if (vertical) c = rotateComponent(c, id);
      for (const [k, v] of Object.entries(props)) c = setProp(c, id, k, v);
      return id;
    },
    wire(a: Point, b: Point) {
      c = addWire(c, a, b);
    },
    get circuit() {
      return c;
    },
  };
  return api;
}

const ok = (r: ReturnType<typeof simulate>): SimulationOk => {
  if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("\n"));
  return r;
};

// مولد 12 V في (0,0): القطب + في (-2,0) والقطب − في (2,0).
// مقاومة في (0,6): طرفاها (-2,6) و (2,6).
function singleLoop(resistance = 1000) {
  const b = build();
  const g = b.add("dc_source", 0, 0, { voltage: 12 });
  const r = b.add("resistor", 0, 6, { resistance });
  b.wire({ x: -2, y: 0 }, { x: -2, y: 6 });
  b.wire({ x: 2, y: 0 }, { x: 2, y: 6 });
  return { b, g, r };
}

describe("solveLinear", () => {
  it("solves a small system and reports singular ones", () => {
    expect(solveLinear([[2, 1], [1, 3]], [3, 5])?.map((v) => +v.toFixed(10))).toEqual([0.8, 1.4]);
    expect(solveLinear([[1, 2], [2, 4]], [1, 2])).toBeNull();
  });
});

describe("simulate: basic laws", () => {
  it("applies Ohm's law in a single loop (I = E / R)", () => {
    const { b, g, r } = singleLoop(1000);
    const res = ok(simulate(b.circuit));
    expect(res.components[r].current).toBeCloseTo(0.012, 6);
    expect(res.components[r].voltage).toBeCloseTo(12, 4);
    expect(res.components[r].power).toBeCloseTo(0.144, 5);
    // المولد يعطي الطاقة: التيار يخرج من قطبه + (تيار داخل سالب).
    expect(res.components[g].current).toBeCloseTo(-0.012, 6);
    expect(res.components[g].power).toBeCloseTo(-0.144, 5);
  });

  it("halves the current when the resistance doubles", () => {
    const i1 = ok(simulate(singleLoop(1000).b.circuit));
    const loop2 = singleLoop(2000);
    const i2 = ok(simulate(loop2.b.circuit));
    expect(i2.components[loop2.r].current / i1.components[singleLoop().r].current).toBeCloseTo(0.5, 6);
  });

  it("gives wire currents with the conventional direction (out of +)", () => {
    const { b } = singleLoop(1000);
    const res = ok(simulate(b.circuit));
    const left = b.circuit.wires.find((w) => w.a.x === -2 && w.b.x === -2)!;
    // السلك الأيسر من (-2,0) إلى (-2,6): التيار يخرج من + نحو المقاومة، أي من a إلى b.
    const sign = left.a.y < left.b.y ? 1 : -1;
    expect(res.wires[left.id] * sign).toBeCloseTo(0.012, 6);
  });

  it("measures with an ammeter in series and a voltmeter in parallel", () => {
    const { b, r } = singleLoop(1000);
    // أمبيرمتر عمودي فوق السلك الأيسر: يُدخل تلقائيًا في السلك. طرفه الأول في الأعلى.
    const a = b.add("ammeter", -2, 3, {}, true);
    // فولطمتر بين طرفي المقاومة.
    const v = b.add("voltmeter", 0, 9);
    b.wire({ x: -2, y: 6 }, { x: -2, y: 9 });
    b.wire({ x: 2, y: 6 }, { x: 2, y: 9 });
    expect(terminalPoints(b.circuit.components.find((c) => c.id === a)!)).toEqual([
      { x: -2, y: 1 },
      { x: -2, y: 5 },
    ]);
    const res = ok(simulate(b.circuit));
    expect(res.components[a].reading?.value).toBeCloseTo(0.012, 6);
    expect(res.components[a].reading?.text).toBe("12 mA");
    expect(res.components[v].reading?.value).toBeCloseTo(12, 3);
    expect(res.components[r].current).toBeCloseTo(0.012, 6);
  });

  it("divides voltage in series (1 kΩ + 2 kΩ on 12 V → 4 V and 8 V)", () => {
    const b = build();
    b.add("dc_source", 0, 0, { voltage: 12 });
    const r1 = b.add("resistor", -4, 6, { resistance: 1000 }); // (-6,6) (-2,6)
    const r2 = b.add("resistor", 4, 6, { resistance: 2000 }); // (2,6) (6,6)
    b.wire({ x: -2, y: 0 }, { x: -6, y: 0 });
    b.wire({ x: -6, y: 0 }, { x: -6, y: 6 });
    b.wire({ x: -2, y: 6 }, { x: 2, y: 6 });
    b.wire({ x: 6, y: 6 }, { x: 6, y: 0 });
    b.wire({ x: 6, y: 0 }, { x: 2, y: 0 });
    const res = ok(simulate(b.circuit));
    expect(res.components[r1].voltage).toBeCloseTo(4, 3);
    expect(res.components[r2].voltage).toBeCloseTo(8, 3);
    expect(res.components[r1].current).toBeCloseTo(0.004, 6);
  });

  it("splits current in parallel branches", () => {
    const b = build();
    const g = b.add("dc_source", 0, 0, { voltage: 12 });
    const r1 = b.add("resistor", 0, 6, { resistance: 1000 });
    const r2 = b.add("resistor", 0, 10, { resistance: 3000 });
    b.wire({ x: -2, y: 0 }, { x: -2, y: 10 });
    b.wire({ x: 2, y: 0 }, { x: 2, y: 10 });
    const res = ok(simulate(b.circuit));
    expect(res.components[r1].current).toBeCloseTo(0.012, 6);
    expect(res.components[r2].current).toBeCloseTo(0.004, 6);
    expect(-res.components[g].current).toBeCloseTo(0.016, 6);
  });

  it("satisfies Kirchhoff's current law at every point", () => {
    const b = build();
    b.add("dc_source", 0, 0, { voltage: 9 });
    b.add("resistor", 0, 6, { resistance: 470 });
    b.add("resistor", 0, 10, { resistance: 1500 });
    b.add("lamp", 8, 4, {}, true);
    b.wire({ x: -2, y: 0 }, { x: -2, y: 10 });
    b.wire({ x: 2, y: 0 }, { x: 2, y: 10 });
    b.wire({ x: 2, y: 0 }, { x: 8, y: 0 });
    b.wire({ x: 8, y: 0 }, { x: 8, y: 2 });
    b.wire({ x: 8, y: 6 }, { x: 8, y: 12 });
    b.wire({ x: 8, y: 12 }, { x: -2, y: 12 });
    b.wire({ x: -2, y: 12 }, { x: -2, y: 10 });
    const circuit = b.circuit;
    const res = ok(simulate(circuit));

    const sum = new Map<string, number>();
    const add = (p: Point, i: number) => sum.set(`${p.x},${p.y}`, (sum.get(`${p.x},${p.y}`) ?? 0) + i);
    for (const w of circuit.wires) {
      add(w.a, -res.wires[w.id]); // يخرج من a
      add(w.b, res.wires[w.id]); // يدخل إلى b
    }
    for (const c of circuit.components) {
      const t = terminalPoints(c);
      if (t.length < 2) continue;
      add(t[0], -res.components[c.id].current);
      add(t[1], res.components[c.id].current);
    }
    for (const [, total] of sum) expect(Math.abs(total)).toBeLessThan(1e-6);
  });

  it("models a lamp as R = U²/P and reports its brightness", () => {
    const b = build();
    b.add("dc_source", 0, 0, { voltage: 12 });
    const h = b.add("lamp", 0, 6, { ratedVoltage: 12, ratedPower: 6 });
    b.wire({ x: -2, y: 0 }, { x: -2, y: 6 });
    b.wire({ x: 2, y: 0 }, { x: 2, y: 6 });
    const res = ok(simulate(b.circuit));
    expect(res.components[h].current).toBeCloseTo(0.5, 5);
    expect(res.components[h].brightness).toBeCloseTo(1, 4);
    expect(res.warnings).toEqual([]);
  });

  it("warns when a lamp gets more than its rated power", () => {
    const b = build();
    b.add("dc_source", 0, 0, { voltage: 24 });
    b.add("lamp", 0, 6, { ratedVoltage: 12, ratedPower: 6 });
    b.wire({ x: -2, y: 0 }, { x: -2, y: 6 });
    b.wire({ x: 2, y: 0 }, { x: 2, y: 6 });
    const res = ok(simulate(b.circuit));
    expect(res.warnings.map((w) => w.code)).toEqual(["lamp-overload"]);
  });
});

describe("simulate: switches and special cases", () => {
  function withSwitch(closed: boolean) {
    const b = build();
    b.add("dc_source", 0, 0, { voltage: 12 });
    const r = b.add("resistor", -4, 6, { resistance: 1000 }); // (-6,6) (-2,6)
    const k = b.add("switch", 4, 6, { closed }); // (2,6) (6,6)
    const v = b.add("voltmeter", 4, 10); // (2,10) (6,10)
    b.wire({ x: -2, y: 0 }, { x: -6, y: 0 });
    b.wire({ x: -6, y: 0 }, { x: -6, y: 6 });
    b.wire({ x: -2, y: 6 }, { x: 2, y: 6 });
    b.wire({ x: 6, y: 6 }, { x: 6, y: 0 });
    b.wire({ x: 6, y: 0 }, { x: 2, y: 0 });
    b.wire({ x: 2, y: 6 }, { x: 2, y: 10 });
    b.wire({ x: 6, y: 6 }, { x: 6, y: 10 });
    return { res: ok(simulate(b.circuit)), r, k, v };
  }

  it("stops the current when the switch is open, and the open switch sees the full voltage", () => {
    const { res, r, v } = withSwitch(false);
    expect(res.components[r].current).toBe(0);
    expect(res.components[v].reading?.value).toBeCloseTo(12, 3);
  });

  it("conducts when the switch is closed, with ~0 V across it", () => {
    const { res, r, v } = withSwitch(true);
    expect(res.components[r].current).toBeCloseTo(0.012, 6);
    expect(res.components[v].reading?.text).toBe("0 V");
  });

  it("shows an ideal closed switch with 0 V and 0 W", () => {
    const { res, k } = withSwitch(true);
    expect(res.components[k].current).toBeCloseTo(0.012, 6);
    expect(res.components[k].voltage).toBe(0);
    expect(res.components[k].power).toBe(0);
  });

  it("refuses to run a short circuit", () => {
    const b = build();
    b.add("dc_source", 0, 0, { voltage: 12 });
    b.wire({ x: -2, y: 0 }, { x: -2, y: 4 });
    b.wire({ x: -2, y: 4 }, { x: 2, y: 4 });
    b.wire({ x: 2, y: 4 }, { x: 2, y: 0 });
    const res = simulate(b.circuit);
    expect(res.ok).toBe(false);
    expect(!res.ok && res.errors[0].code).toBe("short");
  });

  it("treats an ammeter across the source as a short circuit", () => {
    const b = build();
    b.add("dc_source", 0, 0, { voltage: 12 });
    b.add("ammeter", 0, 6);
    b.wire({ x: -2, y: 0 }, { x: -2, y: 6 });
    b.wire({ x: 2, y: 0 }, { x: 2, y: 6 });
    const res = simulate(b.circuit);
    expect(!res.ok && res.errors[0].code).toBe("short");
  });

  it("warns about a component shorted by a wire", () => {
    const { b, r } = singleLoop();
    // مصباح عمودي على السلك الأيمن (يُدخل في السلك) حتى لا يصبح المولد مقصورًا.
    const h = b.add("lamp", 2, 3, {}, true);
    // سلك مستقيم من طرف المقاومة إلى طرفها الآخر: يقصرها عمدًا.
    b.wire({ x: -2, y: 6 }, { x: 2, y: 6 });
    const res = ok(simulate(b.circuit));
    expect(res.components[r].current).toBeCloseTo(0, 6);
    expect(Math.abs(res.components[h].current)).toBeCloseTo(12 / 28.8, 4); // مصباح 12 V / 5 W → R = 28.8 Ω
    expect(res.warnings.some((w) => w.code === "shorted-component" && w.componentIds.includes(r))).toBe(true);
  });

  it("refuses elements the engine does not compute yet", () => {
    const { b } = singleLoop();
    b.add("capacitor", 10, 10);
    const res = simulate(b.circuit);
    expect(!res.ok && res.errors[0].code).toBe("unsupported");
  });

  it("gives zero current without a source", () => {
    const b = build();
    const r = b.add("resistor", 0, 0);
    b.wire({ x: -2, y: 0 }, { x: -2, y: 4 });
    b.wire({ x: -2, y: 4 }, { x: 2, y: 4 });
    b.wire({ x: 2, y: 4 }, { x: 2, y: 0 });
    const res = ok(simulate(b.circuit));
    expect(res.components[r].current).toBe(0);
    expect(res.warnings.some((w) => w.code === "no-source")).toBe(true);
  });

  it("uses a ground as the 0 V reference", () => {
    const { b } = singleLoop();
    b.add("ground", 2, 0);
    const res = ok(simulate(b.circuit));
    expect(res.voltageAt({ x: 2, y: 0 })).toBe(0);
    expect(res.voltageAt({ x: -2, y: 0 })).toBeCloseTo(12, 6);
  });

  it("measures power with a wattmeter (P = U × I)", () => {
    const b = build();
    b.add("dc_source", 0, 0, { voltage: 12 });
    const r = b.add("resistor", 0, 6, { resistance: 1000 }); // (-2,6) (2,6)
    const w = b.add("wattmeter", 6, 10); // I1 (4,10) I2 (8,10) U1 (5,12) U2 (7,12)
    b.wire({ x: -2, y: 0 }, { x: -2, y: 6 });
    b.wire({ x: 2, y: 6 }, { x: 4, y: 6 });
    b.wire({ x: 4, y: 6 }, { x: 4, y: 10 });
    b.wire({ x: 8, y: 10 }, { x: 8, y: 0 });
    b.wire({ x: 8, y: 0 }, { x: 2, y: 0 });
    b.wire({ x: 5, y: 12 }, { x: 5, y: 14 });
    b.wire({ x: 5, y: 14 }, { x: -2, y: 14 });
    b.wire({ x: -2, y: 14 }, { x: -2, y: 6 });
    b.wire({ x: 7, y: 12 }, { x: 7, y: 16 });
    b.wire({ x: 7, y: 16 }, { x: 2, y: 16 });
    b.wire({ x: 2, y: 16 }, { x: 2, y: 6 });
    const res = ok(simulate(b.circuit));
    expect(res.components[r].current).toBeCloseTo(0.012, 6);
    expect(res.components[w].current).toBeCloseTo(0.012, 6);
    expect(res.components[w].voltage).toBeCloseTo(12, 3);
    expect(res.components[w].reading?.value).toBeCloseTo(0.144, 4);
    expect(res.components[w].reading?.text).toBe("144 mW");
  });

  it("keeps wire resistance negligible", () => {
    expect(CONDUCTOR_RESISTANCE).toBeLessThan(1e-3);
  });
});
