import { describe, expect, it } from "vitest";
import {
  advanceSimulation,
  MAX_STEPS_PER_TICK,
  maxStepFor,
  planSteps,
  type Advance,
  type SimClock,
} from "./advance";
import { EMPTY_LOGIC_STATE } from "./logic";
import type { Circuit } from "./model";
import { EMPTY_DC_STATE, type ComponentResult } from "./simulate";
import { buildCircuit } from "./templates/build";

// EB-002 (docs/development-roadmap.md): الخطوة التي يعطيها المختبر للمحرك لا تتجاوز أبدًا حدّها،
// مهما كانت سرعة الزمن. إذا لم تكفِ خطوات النبضة الواحدة، يتأخر الزمن المحسوب بدل أن تكبر الخطوة.

const TICK = 0.05; // نبضة مؤقت المحرر (s)
const START: SimClock = { dc: EMPTY_DC_STATE, logic: EMPTY_LOGIC_STATE, time: 0 };
const idOf = (c: Circuit, label: string) => c.components.find((x) => x.label === label)!.id;

// يحاكي مؤقت المحرر: كل نبضة تطلب TICK × speed من الزمن، حتى يبلغ الزمن المحسوب until.
function runEditor(c: Circuit, speed: number, until: number) {
  let clock = START;
  let last: Record<string, ComponentResult> = {};
  const steps: Advance[] = [];
  let previous = 0;
  let largestGap = 0;
  while (clock.time < until - 1e-12) {
    const next = advanceSimulation(c, clock, Math.min(until, clock.time + TICK * speed), (t, components) => {
      largestGap = Math.max(largestGap, t - previous);
      previous = t;
      last = components;
    });
    if (next.time === clock.time) throw new Error("the simulation did not advance");
    steps.push(next);
    clock = next;
  }
  return { clock, last, steps, largestGap };
}

describe("planSteps", () => {
  it("covers the whole request when the step budget is enough", () => {
    const plan = planSteps(0.1, 0.15, 1e-3);
    expect(plan).toMatchObject({ steps: 50, end: 0.15, limited: false });
    expect(plan.dt).toBeLessThanOrEqual(1e-3);
  });

  it("stops early instead of stretching the step when the budget is not enough", () => {
    // 50 ms بخطوة T/1000 لتواتر 50 Hz (أي 20 µs) تحتاج 2500 خطوة.
    const plan = planSteps(0, 0.05, 2e-5);
    expect(plan.steps).toBe(MAX_STEPS_PER_TICK);
    expect(plan.dt).toBe(2e-5);
    expect(plan.end).toBeCloseTo(MAX_STEPS_PER_TICK * 2e-5, 12);
    expect(plan.limited).toBe(true);
  });

  it("never exceeds maxDt nor the step budget, and ends at the target whenever it can", () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let k = 0; k < 2000; k++) {
      const from = random() * 10;
      const span = 10 ** (-6 + random() * 6);
      const maxDt = 10 ** (-7 + random() * 5);
      const plan = planSteps(from, from + span, maxDt);
      expect(plan.dt).toBeLessThanOrEqual(maxDt);
      expect(plan.steps).toBeLessThanOrEqual(MAX_STEPS_PER_TICK);
      expect(plan.steps).toBeGreaterThan(0);
      if (plan.limited) expect(plan.end).toBeLessThan(from + span);
      else expect(plan.end).toBe(from + span);
      expect(Math.abs(from + plan.steps * plan.dt - plan.end)).toBeLessThan(1e-9);
    }
  });

  it("does nothing when the target is not ahead, and takes one step without a limit", () => {
    expect(planSteps(1, 1, 1e-3)).toMatchObject({ steps: 0, end: 1, limited: false });
    expect(planSteps(1, 0.5, 1e-3)).toMatchObject({ steps: 0, end: 1, limited: false });
    expect(planSteps(0, 0.05, Infinity)).toMatchObject({ steps: 1, dt: 0.05, end: 0.05, limited: false });
  });
});

// G (12 V، 50 Hz) → أمبيرمتر AC → R = 100 Ω → C، و Xc = 1 / (C ω) = 100 Ω.
const U = 12;
const F = 50;
const R = 100;
const C = 1 / (2 * Math.PI * F * R);
const rc = buildCircuit((b) => {
  b.add("ac_source", 0, 4, { vertical: true, label: "G", props: { voltage: U, frequency: F } });
  b.add("ammeter", 4, 2, { label: "A", props: { ac: true } });
  b.add("resistor", 10, 2, { label: "R", props: { resistance: R } });
  b.add("capacitor", 14, 4, { vertical: true, label: "C", props: { capacitance: C } });
  b.wire([0, 2], [2, 2]);
  b.wire([6, 2], [8, 2]);
  b.wire([12, 2], [14, 2]);
  b.wire([14, 6], [0, 6]);
});

// ساعة 10 kHz تعدّ بعداد 4 بت (R = 0 بمدخل منطقي). mixed: Q0 يغذي مقاومة نحو الأرضي.
const counter = (mixed: boolean) =>
  buildCircuit((b) => {
    b.add("clock", 0, 0, { label: "CLK", props: { frequency: 10_000 } });
    b.add("counter4", 8, 1, { label: "CT" });
    b.add("logic_input", 0, 4, { label: "RAZ" });
    b.wire([2, 0], [5, 0]);
    b.wire([2, 4], [5, 4], [5, 2]);
    if (mixed) {
      b.add("resistor", 14, -2, { label: "R", props: { resistance: 1000 } });
      b.add("ground", 16, 0);
      b.wire([11, -2], [12, -2]);
      b.wire([16, -2], [16, 0]);
    }
  });
// الجبهات الصاعدة للساعة في ]0, t]: عند (n + ½) / f.
const risingEdges = (f: number, t: number) => Math.floor(t * f + 0.5 + 1e-9);

describe("maxStepFor", () => {
  it("takes the limit of the engine that runs the circuit in time", () => {
    expect(maxStepFor(rc)).toBeCloseTo(1 / (1000 * F), 15); // متناوب مع مكثفة: T/1000
    expect(maxStepFor(counter(false))).toBeCloseTo(1 / (4 * 10_000), 15); // ربع دور الساعة
    expect(maxStepFor(counter(true))).toBeCloseTo(1 / (4 * 10_000), 15); // الأقصر بين الجزأين
    const withoutClock = buildCircuit((b) => b.add("logic_input", 0, 0));
    expect(maxStepFor(withoutClock)).toBe(Infinity);
  });
});

describe("advanceSimulation", () => {
  it("keeps every step of a 50 Hz RC circuit within T/1000 at full speed", () => {
    const { steps, largestGap } = runEditor(rc, 1, 0.1);
    // كل نبضة تطلب 50 ms (2500 خطوة)، فتُحدّ بـ 400 خطوة (عدا الأخيرة التي تكمل إلى 0.1 s).
    expect(steps.slice(0, -1).every((s) => s.limited)).toBe(true);
    expect(Math.max(...steps.map((s) => s.dt))).toBeLessThanOrEqual(maxStepFor(rc));
    expect(largestGap).toBeLessThanOrEqual(maxStepFor(rc) * (1 + 1e-9));
  });

  it("gives the same RMS current at full speed as at the default speed, close to U / Z", () => {
    const expected = U / Math.hypot(R, 1 / (2 * Math.PI * F * C));
    const fast = runEditor(rc, 1, 0.2);
    const slow = runEditor(rc, 1 / F, 0.2);
    const fastI = fast.last[idOf(rc, "A")].reading!.value;
    const slowI = slow.last[idOf(rc, "A")].reading!.value;
    // الخطوة نفسها (20 µs) في السرعتين؛ يبقى فرق تقريب عشري في توقيت الخطوات فقط.
    expect(Math.abs(fastI - slowI) / slowI).toBeLessThan(1e-4);
    // أويلر العكسية عند T/1000: خطأ نحو 0.15 % (انظر maxAnalogStep).
    expect(Math.abs(fastI - expected) / expected).toBeLessThan(2e-3);
  });

  it("shows the time the engine actually reached", () => {
    const next = advanceSimulation(rc, START, TICK);
    expect(next.limited).toBe(true);
    expect(next.time).toBeCloseTo(MAX_STEPS_PER_TICK * maxStepFor(rc), 12);
    expect(next.time).toBeLessThan(TICK);
    expect(next.dc.time).toBeCloseTo(next.time, 12);
  });

  it("does not lose a 10 kHz clock edge at full speed (logic engine)", () => {
    const c = counter(false);
    const { clock } = runEditor(c, 1, 0.03);
    expect(clock.time).toBeCloseTo(0.03, 12);
    expect(clock.logic.memory[idOf(c, "CT")].count).toBe(risingEdges(10_000, clock.time) % 16);
  });

  it("does not lose a 10 kHz clock edge at full speed (mixed circuit)", () => {
    const c = counter(true);
    const { clock, steps } = runEditor(c, 1, 0.02);
    expect(steps.every((s) => s.dt <= maxStepFor(c))).toBe(true);
    expect(clock.logic.memory[idOf(c, "CT")].count).toBe(risingEdges(10_000, clock.time) % 16);
  });

  it("stops at the last good step when the circuit cannot be solved", () => {
    // مولد مقصور بسلك: كل خطوة ترفض، فلا يتقدم الزمن.
    const shorted = buildCircuit((b) => {
      b.add("dc_source", 0, 0, { label: "G" });
      b.add("capacitor", 0, 4, { label: "C" });
      b.wire([-2, 0], [-2, 4]);
      b.wire([2, 0], [2, 4]);
      b.wire([-2, 4], [-2, 6], [2, 6], [2, 4]);
    });
    const next = advanceSimulation(shorted, START, TICK);
    expect(next.time).toBe(0);
    expect(next.dt).toBe(0);
    expect(next.limited).toBe(false);
  });
});

describe("advanceSimulation with a time budget", () => {
  // ساعة مزيفة: كل قراءة تتقدم 10 ms، فكأن كل خطوة تستغرق 10 ms.
  const fakeClock = () => {
    let t = 0;
    return () => (t += 10);
  };

  it("stops when the computation runs out of time, without stretching the step", () => {
    // 1 ms من الزمن المحاكى تكفيها 50 خطوة (20 µs)، لكن الحد 25 ms لا يتسع إلا لثلاث.
    const next = advanceSimulation(rc, START, 1e-3, undefined, { ms: 25, now: fakeClock() });
    expect(next.limited).toBe(true);
    expect(next.dt).toBeLessThanOrEqual(maxStepFor(rc));
    expect(next.time).toBeCloseTo(3 * next.dt, 12);
    expect(next.dc.time).toBeCloseTo(next.time, 12);
    // بلا حد: يبلغ الزمن المطلوب كله.
    expect(advanceSimulation(rc, START, 1e-3)).toMatchObject({ time: 1e-3, limited: false });
  });

  it("always takes the first step, so time advances even on a slow device", () => {
    for (const c of [rc, counter(false), counter(true)]) {
      const next = advanceSimulation(c, START, 1e-3, undefined, { ms: 0, now: fakeClock() });
      expect(next.time).toBeGreaterThan(0);
      expect(next.limited).toBe(true);
    }
  });

  it("changes nothing when the budget is enough", () => {
    const next = advanceSimulation(rc, START, 1e-3, undefined, { ms: 1e9, now: fakeClock() });
    expect(next).toMatchObject({ time: 1e-3, limited: false });
  });
});
