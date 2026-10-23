import { describe, expect, it } from "vitest";
import type { ComponentKind } from "./catalog";
import { clockValue, EMPTY_LOGIC_STATE, nextClockEdge, simulateLogic, type LogicOk, type LogicState } from "./logic";
import { addComponent, addWire, emptyCircuit, setProp, type Circuit, type Point } from "./model";

function build() {
  let c: Circuit = emptyCircuit();
  let state: LogicState = EMPTY_LOGIC_STATE;
  let last: LogicOk | null = null;
  let now = 0;
  const api = {
    add(kind: ComponentKind, x: number, y: number, props: Record<string, number | boolean> = {}) {
      c = addComponent(c, kind, { x, y });
      const id = c.components[c.components.length - 1].id;
      for (const [k, v] of Object.entries(props)) c = setProp(c, id, k, v);
      return id;
    },
    wire(a: Point, b: Point) {
      c = addWire(c, a, b);
    },
    set(id: string, high: boolean) {
      c = setProp(c, id, "high", high);
      return api.run(now);
    },
    // يحاكي في الزمن t مع تمرير الحالة السابقة، كما يفعل المختبر.
    run(t = now) {
      now = t;
      const r = simulateLogic(c, state, t);
      if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("\n"));
      state = r.state;
      last = r;
      return r;
    },
    // يتقدم بالزمن من اللحظة الحالية إلى t بخطوات صغيرة حتى لا تفوته أي جبهة (الزمن لا يعود إلى الوراء).
    runUntil(t: number, dt = 0.125) {
      for (let x = now; x < t - 1e-9; x = Math.min(t, x + dt)) api.run(Math.min(t, x + dt));
      return api.run(t);
    },
    q(id: string) {
      return last!.components[id].logic;
    },
  };
  return api;
}

describe("clock", () => {
  it("is a square wave starting at 0", () => {
    expect([0, 0.25, 0.5, 0.99, 1, 1.5].map((t) => clockValue(1, t))).toEqual([0, 0, 1, 1, 0, 1]);
    expect(clockValue(0, 5)).toBe(0);
  });

  it("finds the next edge of any clock", () => {
    let c = addComponent(emptyCircuit(), "clock", { x: 0, y: 0 });
    c = setProp(c, c.components[0].id, "frequency", 2);
    expect(nextClockEdge(c, 0)).toBeCloseTo(0.25);
    expect(nextClockEdge(c, 0.25)).toBeCloseTo(0.5);
    expect(nextClockEdge(emptyCircuit(), 0)).toBeNull();
  });
});

// قلاب في (10,0): المدخلان (7,-1) و (7,1)، المخرجان (13,-1) و (13,1).
// مدخل منطقي في (5,y) مخرجه في (7,y): متصل مباشرة دون سلك.
describe("edge-triggered flip-flops (manual clock)", () => {
  it("D: copies D to Q only on the rising edge", () => {
    const t = build();
    const d = t.add("logic_input", 5, -1);
    const ck = t.add("logic_input", 5, 1);
    const ff = t.add("d_flipflop", 10, 0);
    t.run();
    expect(t.q(ff)).toBe(0); // يبدأ بـ 0
    t.set(d, true);
    expect(t.q(ff)).toBe(0); // لا جبهة بعد
    t.set(ck, true);
    expect(t.q(ff)).toBe(1); // جبهة صاعدة: Q = D
    t.set(d, false);
    expect(t.q(ff)).toBe(1); // D تغير بلا جبهة: Q ثابت
    t.set(ck, false);
    expect(t.q(ff)).toBe(1); // جبهة نازلة: لا تغيير
    t.set(ck, true);
    expect(t.q(ff)).toBe(0);
  });

  it("JK: hold, set, reset and toggle", () => {
    const t = build();
    const j = t.add("logic_input", 5, -2); // (7,-2)
    const ck = t.add("logic_input", 5, 0); // (7,0)
    const k = t.add("logic_input", 5, 2); // (7,2)
    const ff = t.add("jk_flipflop", 10, 0);
    t.run();
    const pulse = () => {
      t.set(ck, true);
      t.set(ck, false);
      return t.q(ff);
    };
    t.set(j, true);
    expect(pulse()).toBe(1); // J=1 K=0 → 1
    t.set(j, false);
    expect(pulse()).toBe(1); // J=0 K=0 → حفظ
    t.set(k, true);
    expect(pulse()).toBe(0); // J=0 K=1 → 0
    t.set(j, true);
    expect(pulse()).toBe(1); // J=1 K=1 → عكس
    expect(pulse()).toBe(0);
  });

  it("RSH: flags the forbidden S = R = 1 on an edge", () => {
    const t = build();
    t.add("logic_input", 5, -2, { high: true }); // S
    const ck = t.add("logic_input", 5, 0);
    t.add("logic_input", 5, 2, { high: true }); // R
    const ff = t.add("rsh_flipflop", 10, 0);
    t.run();
    const r = t.set(ck, true);
    expect(t.q(ff)).toBe("X");
    expect(r.warnings.some((w) => w.code === "logic-forbidden")).toBe(true);
  });
});

describe("RS latch (level-sensitive box)", () => {
  it("sets, holds, resets, and flags S = R = 1", () => {
    const t = build();
    const s = t.add("logic_input", 5, -1);
    const r = t.add("logic_input", 5, 1);
    const ff = t.add("rs_latch", 10, 0);
    t.run();
    t.set(s, true);
    expect(t.q(ff)).toBe(1);
    t.set(s, false);
    expect(t.q(ff)).toBe(1);
    t.set(r, true);
    expect(t.q(ff)).toBe(0);
    const res = t.set(s, true);
    expect(res.warnings.some((w) => w.code === "logic-forbidden")).toBe(true);
    expect(res.valueAt({ x: 13, y: -1 })).toBe(0); // Q
    expect(res.valueAt({ x: 13, y: 1 })).toBe(0); // Q̄
  });
});

describe("with a clock generator", () => {
  it("T flip-flop with T = 1 divides the clock frequency by 2", () => {
    const t = build();
    t.add("logic_input", 5, -1, { high: true }); // T
    t.add("clock", 5, 1, { frequency: 1 }); // C — جبهات صاعدة عند 0.5، 1.5، 2.5 ...
    const ff = t.add("t_flipflop", 10, 0);
    expect([0.25, 0.75, 1.75, 2.75].map((x) => (t.runUntil(x), t.q(ff)))).toEqual([0, 1, 0, 1]);
  });

  it("4-bit counter counts rising edges and R resets it", () => {
    const t = build();
    t.add("clock", 5, -1, { frequency: 1 }); // C
    const reset = t.add("logic_input", 5, 1); // R
    const ctr = t.add("counter4", 10, 0);
    const r = t.runUntil(2.75); // جبهات عند 0.5، 1.5، 2.5
    expect(r.components[ctr].reading?.text).toBe("N = 3");
    expect(r.valueAt({ x: 13, y: -3 })).toBe(1); // Q0
    expect(r.valueAt({ x: 13, y: -1 })).toBe(1); // Q1
    expect(r.valueAt({ x: 13, y: 1 })).toBe(0); // Q2
    t.set(reset, true);
    expect(t.run(2.75).components[ctr].reading?.text).toBe("N = 0");
  });

  it("wraps around after 15", () => {
    const t = build();
    t.add("clock", 5, -1, { frequency: 1 });
    t.add("logic_input", 5, 1);
    const ctr = t.add("counter4", 10, 0);
    expect(t.runUntil(16.75).components[ctr].reading?.text).toBe("N = 1"); // 17 جبهة
  });

  it("shift register shifts D in on every rising edge", () => {
    const t = build();
    const d = t.add("logic_input", 5, -1, { high: true }); // D
    t.add("clock", 5, 1, { frequency: 1 }); // C
    const reg = t.add("shift_register4", 10, 0);
    expect(t.runUntil(1.75).components[reg].reading?.text).toBe("1 1 0 0");
    t.set(d, false);
    expect(t.runUntil(2.75).components[reg].reading?.text).toBe("0 1 1 0");
  });

  it("two T flip-flops make a 2-bit asynchronous (ripple) counter", () => {
    const t = build();
    t.add("logic_input", 5, -1, { high: true }); // T1
    t.add("clock", 5, 1, { frequency: 1 }); // C1
    const ff1 = t.add("t_flipflop", 10, 0); // Q1 (13,-1)، Q̄1 (13,1)
    t.add("logic_input", 15, -1, { high: true }); // T2 (17,-1)
    const ff2 = t.add("t_flipflop", 20, 0); // C2 (17,1)
    t.wire({ x: 13, y: 1 }, { x: 17, y: 1 }); // Q̄1 → C2: العد تصاعدي
    const count = () => (t.q(ff2) === 1 ? 2 : 0) + (t.q(ff1) === 1 ? 1 : 0);
    expect([0.25, 0.75, 1.75, 2.75, 3.75].map((x) => (t.runUntil(x), count()))).toEqual([0, 1, 2, 3, 0]);
  });

  it("warns when the counter reset is left unconnected", () => {
    const t = build();
    t.add("clock", 5, -1, { frequency: 1 });
    const ctr = t.add("counter4", 10, 0);
    const r = t.run();
    expect(r.warnings.some((w) => w.code === "logic-floating" && w.componentIds.includes(ctr))).toBe(true);
  });
});
