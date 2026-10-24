import { describe, expect, it } from "vitest";
import { DRAFT_LESSONS } from "../../curriculum/draft-data";
import { EMPTY_LOGIC_STATE, simulateLogic, type LogicOk, type LogicState } from "../logic";
import { setProp, type Circuit } from "../model";
import { runCircuit } from "../run";
import { EMPTY_DC_STATE, simulate, stepTransient, type DcState, type SimulationOk } from "../simulate";
import { parseCircuit, serializeCircuit } from "../storage";
import { EMPTY_MIXED_STATE, simulateMixed, type MixedOk, type MixedState } from "../mixed";
import { getTemplate, TEMPLATES, templatesForLesson } from "./index";

const circuitOf = (slug: string) => getTemplate(slug)!.circuit;
const idOf = (c: Circuit, label: string) => c.components.find((x) => x.label === label)!.id;

// يتقدم بالزمن خطوة خطوة كما يفعل المختبر.
function timeline(circuit: Circuit) {
  let state: LogicState = EMPTY_LOGIC_STATE;
  let now = 0;
  let last: LogicOk;
  const at = (t: number) => {
    const r = simulateLogic(circuit, state, t);
    if (!r.ok) throw new Error(r.errors[0].message);
    state = r.state;
    now = t;
    last = r;
    return r;
  };
  return {
    until(t: number) {
      for (let x = now; x < t - 1e-9; x = Math.min(t, x + 0.05)) at(Math.min(t, x + 0.05));
      return at(t);
    },
    get last() {
      return last;
    },
  };
}

describe("template library", () => {
  it("has unique slugs", () => {
    const slugs = TEMPLATES.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("links only to lessons that exist in the curriculum", () => {
    const lessons = new Set(DRAFT_LESSONS.map((l) => l.slug));
    for (const t of TEMPLATES) for (const s of t.lessonSlugs) expect(lessons.has(s), `${t.slug} → ${s}`).toBe(true);
  });

  it.each(TEMPLATES.map((t) => [t.slug, t] as const))("%s runs without errors or unconnected inputs", (_, t) => {
    const run = runCircuit(t.circuit);
    expect(run.result.ok, JSON.stringify(!run.result.ok && run.result.errors)).toBe(true);
    if (run.result.ok) {
      const bad = run.result.warnings.filter((w) => w.code === "logic-floating" || w.code === "shorted-component" || w.code === "timer-floating" || w.code === "timer-supply" || w.code.startsWith("bridge-") || w.code === "control-floating");
      expect(bad.map((w) => w.message)).toEqual([]);
    }
  });

  it.each(TEMPLATES.map((t) => [t.slug, t] as const))("%s survives saving and loading", (_, t) => {
    expect(parseCircuit(serializeCircuit(t.circuit))).toEqual(t.circuit);
  });

  it("finds the templates of a lesson", () => {
    expect(templatesForLesson("async-counter-jk").map((t) => t.slug)).toContain("ripple-counter-3bit");
    expect(templatesForLesson("no-such-lesson")).toEqual([]);
  });
});

describe("templates behave as their explanation says", () => {
  it("ohms-law: 12 V / 1 kΩ = 12 mA on the ammeter, 12 V on the voltmeter", () => {
    const c = circuitOf("ohms-law");
    const r = simulate(c) as SimulationOk;
    expect(r.components[idOf(c, "A1")].reading?.text).toBe("12 mA");
    expect(r.components[idOf(c, "V1")].reading?.text).toBe("12 V");
  });

  it("voltage-divider: 4 V and 8 V", () => {
    const c = circuitOf("voltage-divider");
    const r = simulate(c) as SimulationOk;
    expect(r.components[idOf(c, "V1")].reading?.text).toBe("4 V");
    expect(r.components[idOf(c, "V2")].reading?.text).toBe("8 V");
  });

  it("lamps-series-parallel: parallel lamps get full power, series lamps a quarter", () => {
    const c = circuitOf("lamps-series-parallel");
    const r = simulate(c) as SimulationOk;
    const b = (label: string) => r.components[idOf(c, label)].brightness!;
    expect(b("H1")).toBeCloseTo(0.25, 3);
    expect(b("H2")).toBeCloseTo(0.25, 3);
    expect(b("H3")).toBeCloseTo(1, 3);
    expect(b("H4")).toBeCloseTo(1, 3);
  });

  it("open-switch: 12 V across the open switch, 0 V once closed", () => {
    let c = circuitOf("open-switch");
    expect((simulate(c) as SimulationOk).components[idOf(c, "V1")].reading?.text).toBe("12 V");
    c = setProp(c, idOf(c, "K1"), "closed", true);
    expect((simulate(c) as SimulationOk).components[idOf(c, "V1")].reading?.text).toBe("0 V");
  });

  it("logic-gates-truth-table: A = B = 1 gives ET = 1, OU = 1, XOR = 0", () => {
    let c = circuitOf("logic-gates-truth-table");
    c = setProp(setProp(c, idOf(c, "A"), "high", true), idOf(c, "B"), "high", true);
    const r = simulateLogic(c) as LogicOk;
    expect(["S1", "S2", "S3"].map((l) => r.components[idOf(c, l)].logic)).toEqual([1, 1, 0]);
  });

  it("nor-memory: starts unknown, then set and hold", () => {
    let c = circuitOf("nor-memory");
    let r = simulateLogic(c) as LogicOk;
    expect(r.components[idOf(c, "Q")].logic).toBe("X");
    c = setProp(c, idOf(c, "S"), "high", true);
    r = simulateLogic(c, r.state) as LogicOk;
    c = setProp(c, idOf(c, "S"), "high", false);
    r = simulateLogic(c, r.state) as LogicOk;
    expect(r.components[idOf(c, "Q")].logic).toBe(1);
    expect(r.components[idOf(c, "Q̄")].logic).toBe(0);
  });

  it("ripple-counter-3bit: counts 0..7 then wraps", () => {
    const c = circuitOf("ripple-counter-3bit");
    const tl = timeline(c);
    const count = () => ["Q3", "Q2", "Q1"].map((l) => tl.last.components[idOf(c, l)].logic).join("");
    // جبهات صاعدة عند 0.5، 1.5، 2.5 ...
    const seen = [0.25, 0.75, 1.75, 2.75, 3.75, 4.75, 5.75, 6.75, 7.75, 8.75].map((t) => (tl.until(t), count()));
    expect(seen).toEqual(["000", "001", "010", "011", "100", "101", "110", "111", "000", "001"]);
  });

  it("counter-mod6: never goes past 5", () => {
    const c = circuitOf("counter-mod6");
    const tl = timeline(c);
    const values = [0.75, 1.75, 2.75, 3.75, 4.75, 5.75, 6.75].map(
      (t) => tl.until(t).components[idOf(c, "CT")].reading?.text,
    );
    expect(values).toEqual(["N = 1", "N = 2", "N = 3", "N = 4", "N = 5", "N = 0", "N = 1"]);
  });

  it("counter-decade: 9 then back to 0", () => {
    const c = circuitOf("counter-decade"); // 2 Hz: جبهات عند 0.25، 0.75، ...
    const tl = timeline(c);
    expect(tl.until(4.6).components[idOf(c, "CT")].reading?.text).toBe("N = 9");
    expect(tl.until(5.1).components[idOf(c, "CT")].reading?.text).toBe("N = 0");
  });

  it("register-d-flipflops: the E bit travels through Q1..Q4", () => {
    const c = circuitOf("register-d-flipflops"); // 0.5 Hz: جبهات عند 1، 3، 5، 7
    const tl = timeline(c);
    const q = () => ["Q1", "Q2", "Q3", "Q4"].map((l) => tl.last.components[idOf(c, l)].logic).join("");
    tl.until(1.5);
    expect(q()).toBe("1000");
    tl.until(7.5);
    expect(q()).toBe("1111");
  });
});

describe("rc-charge-discharge", () => {
  it("charges to ~63 % of 12 V after τ = R1·C, then discharges to ~37 % after R2·C", () => {
    let c = circuitOf("rc-charge-discharge");
    const step = (circuit: Circuit, seconds: number, start: DcState) => {
      let state = start;
      let last: SimulationOk | null = null;
      for (let t = 0; t < seconds - 1e-9; t += 1e-3) {
        last = simulate(circuit, { state, dt: 1e-3 }) as SimulationOk;
        state = last.state;
      }
      return last!;
    };
    c = setProp(c, idOf(c, "K1"), "closed", true);
    const charged = step(c, 2.2, EMPTY_DC_STATE);
    const u = Math.abs(charged.components[idOf(c, "C")].voltage);
    expect(u).toBeCloseTo(12 * (1 - Math.exp(-1)), 1);
    expect(Math.abs(charged.components[idOf(c, "V1")].reading!.value)).toBeCloseTo(u, 3);
    expect(charged.components[idOf(c, "A1")].reading!.value).toBeGreaterThan(0); // الأمبيرمتر في الاتجاه الصحيح

    c = setProp(setProp(c, idOf(c, "K1"), "closed", false), idOf(c, "K2"), "closed", true);
    const discharged = step(c, 4700 * 220e-6, charged.state);
    expect(Math.abs(discharged.components[idOf(c, "C")].voltage)).toBeCloseTo(u * Math.exp(-1), 1);
  });
});

describe("NE555 templates", () => {
  // يتقدم بخطوات 1 ms كما يفعل المختبر، ويسجل توتر مخرج U1 وتوتر C1.
  const advance = (circuit: Circuit, seconds: number, start: DcState, t0 = 0) => {
    let state = start;
    const samples: { t: number; out: number; uc: number; lamp: number }[] = [];
    for (let i = 1; i <= Math.round(seconds / 1e-3); i++) {
      const r = stepTransient(circuit, state, 1e-3) as SimulationOk;
      state = r.state;
      samples.push({
        t: t0 + i * 1e-3,
        out: r.components[idOf(circuit, "U1")].voltage,
        uc: r.components[idOf(circuit, "C1")].voltage,
        lamp: Math.abs(r.components[idOf(circuit, "H")].current),
      });
    }
    return { samples, state };
  };
  const fallingEdges = (s: { t: number; out: number }[]) => s.filter((x, i) => i > 0 && s[i - 1].out >= 6 && x.out < 6).map((x) => x.t);
  const risingEdges = (s: { t: number; out: number }[]) => s.filter((x, i) => i > 0 && s[i - 1].out < 6 && x.out >= 6).map((x) => x.t);

  it("are listed for the NE555 lessons", () => {
    expect(templatesForLesson("ne555").map((t) => t.slug)).toEqual(["ne555-astable", "ne555-monostable"]);
    expect(templatesForLesson("ne555-clock").map((t) => t.slug)).toEqual(["ne555-astable"]);
    expect(templatesForLesson("timer-ne555").map((t) => t.slug)).toEqual(["ne555-monostable"]);
  });

  it("ne555-astable: blinks at ≈ 0.99 Hz, C1 between 4 V and 8 V, tH ≈ 0.54 s, tL ≈ 0.47 s", () => {
    const c = circuitOf("ne555-astable");
    const { samples } = advance(c, 5, EMPTY_DC_STATE);
    const rises = risingEdges(samples);
    const period = (rises.at(-1)! - rises[1]) / (rises.length - 2);
    expect(1 / period).toBeCloseTo(1.44 / ((10_000 + 2 * 68_000) * 10e-6), 1);
    const fall = fallingEdges(samples).find((t) => t > rises[1])!;
    expect(fall - rises[1]).toBeCloseTo(0.54, 1);
    expect(rises[2] - fall).toBeCloseTo(0.47, 1);
    const later = samples.filter((s) => s.t > rises[1]);
    expect(Math.max(...later.map((s) => s.uc))).toBeCloseTo(8, 1);
    expect(Math.min(...later.map((s) => s.uc))).toBeCloseTo(4, 1);
    // المصباح يسحب حوالي 100 mA، أقل من 200 mA المسموح بها لمخرج NE555.
    expect(Math.max(...samples.map((s) => s.lamp))).toBeLessThan(0.2);
  });

  it("ne555-monostable: a short press lights the lamp for 1.1 × R × C1 ≈ 1.1 s", () => {
    const c = circuitOf("ne555-monostable");
    const idle = advance(c, 0.5, EMPTY_DC_STATE);
    expect(idle.samples.every((s) => s.out < 0.01)).toBe(true);
    const pressed = advance(setProp(c, idOf(c, "BP"), "pressed", true), 0.02, idle.state, 0.5);
    const after = advance(c, 2, pressed.state, 0.52);
    const fall = fallingEdges([...pressed.samples, ...after.samples])[0];
    expect(fall - 0.5).toBeCloseTo(1.1 * 100_000 * 10e-6, 1);
    expect(after.samples.at(-1)!.out).toBeLessThan(0.01);
  });

  it("ne555-monostable: holding the button keeps OUT high past T", () => {
    const c = circuitOf("ne555-monostable");
    const held = advance(setProp(c, idOf(c, "BP"), "pressed", true), 1.5, EMPTY_DC_STATE);
    expect(held.samples.at(-1)!.out).toBeGreaterThan(11);
  });
});

describe("counting-timer-ne555", () => {
  // يتقدم بخطوات 1 ms كما يفعل المختبر في الدارات المختلطة.
  const advance = (circuit: Circuit, seconds: number, start: MixedState, t0 = 0) => {
    let state = start;
    const samples: { t: number; fin: string; n: string; out: number }[] = [];
    for (let i = 1; i <= Math.round(seconds / 1e-3); i++) {
      const r = simulateMixed(circuit, state, t0 + i * 1e-3, 1e-3) as MixedOk;
      if (!r.ok) throw new Error("mixed run failed");
      state = r.state;
      samples.push({
        t: t0 + i * 1e-3,
        fin: String(r.components[idOf(circuit, "FIN")].logic),
        n: r.components[idOf(circuit, "CT")].reading!.text,
        out: r.components[idOf(circuit, "U1")].voltage,
      });
    }
    return { samples, state };
  };
  const c = circuitOf("counting-timer-ne555");
  // أول جبهة يعدها العداد بعد شحن C1 من 0 V ثم تفريغها، ثم جبهة كل دور.
  const period = Math.LN2 * (10_000 + 2 * 68_000) * 10e-6;
  const firstEdge = Math.log(3) * (10_000 + 68_000) * 10e-6 + Math.LN2 * 68_000 * 10e-6;

  it("lights FIN after 5 counted pulses, then stops the clock and holds N = 5", () => {
    const run = advance(c, 8, EMPTY_MIXED_STATE);
    const done = run.samples.find((s) => s.fin === "1")!;
    expect(done.t).toBeCloseTo(firstEdge + 4 * period, 1);
    expect(run.samples.filter((s) => s.t < done.t).every((s) => s.fin === "0")).toBe(true);
    const after = run.samples.filter((s) => s.t > done.t + 0.05);
    expect(after.every((s) => s.n === "N = 5" && s.fin === "1" && s.out < 0.01)).toBe(true);
  }, 30_000);

  it("RAZ resets the counter and restarts the timing", () => {
    const first = advance(c, 7, EMPTY_MIXED_STATE);
    const reset = advance(setProp(c, idOf(c, "RAZ"), "high", true), 0.2, first.state, 7);
    expect(reset.samples.at(-1)).toMatchObject({ n: "N = 0", fin: "0" });
    const again = advance(c, 7, reset.state, 7.2);
    const done = again.samples.find((s) => s.fin === "1");
    expect(done).toBeDefined();
    expect(done!.t - 7.2).toBeGreaterThan(4 * period);
  }, 30_000);
});

describe("diode and transistor templates", () => {
  const dc = (c: Circuit) => {
    const r = simulate(c, { state: EMPTY_DC_STATE, dt: 1e-3 });
    if (!r.ok) throw new Error(r.errors[0].message);
    return r;
  };
  const close = (c: Circuit, ...labels: string[]) => labels.reduce((x, l) => setProp(x, idOf(x, l), "closed", true), c);

  it("led-resistor: R = (5 − 2) / 20 mA = 150 Ω gives the rated current", () => {
    const c = close(circuitOf("led-resistor"), "K");
    const led = dc(c).components[idOf(c, "LED")];
    expect(led.current).toBeCloseTo(0.02, 5);
    expect(led.brightness).toBeCloseTo(1, 2);
    expect(dc(circuitOf("led-resistor")).components[idOf(c, "LED")].current).toBe(0);
  });

  it("transistor-switch: blocked with K open, saturated with K closed", () => {
    const open = circuitOf("transistor-switch");
    expect(dc(open).components[idOf(open, "T")].transistor!.mode).toBe("off");
    const c = close(open, "K");
    const r = dc(c);
    expect(r.components[idOf(c, "T")].transistor!.mode).toBe("saturated");
    expect(r.components[idOf(c, "T")].transistor!.ib).toBeCloseTo(11.3 / 10_000, 6);
    expect(r.components[idOf(c, "H")].brightness).toBeGreaterThan(0.9);
    // RB = 47 kΩ: خطي، والمصباح خافت (كما في «جرّب بنفسك»).
    const weak = setProp(c, idOf(c, "RB"), "resistance", 47_000);
    expect(dc(weak).components[idOf(c, "T")].transistor!.mode).toBe("active");
  });

  it("darlington-vs-npn: same 1 MΩ base resistor, only the Darlington lights its lamp", () => {
    const c = close(circuitOf("darlington-vs-npn"), "K1", "K2");
    const r = dc(c);
    expect(r.components[idOf(c, "T1")].transistor!.ic).toBeCloseTo(100 * (11.3 / 1e6), 6);
    expect(r.components[idOf(c, "H1")].brightness).toBeLessThan(0.01);
    expect(r.components[idOf(c, "T2")].transistor!.mode).toBe("saturated");
    // VCEsat للدارلنغتون حوالي 0.9 V: يأخذ المصباح 11.1 V فقط.
    expect(r.components[idOf(c, "H2")].brightness).toBeCloseTo(((12 - 0.9) / 12) ** 2, 2);
  });

  it("mosfet-switch: VGS ≈ 10.9 V turns it on (≈ 0.42 A); RGS turns it off when K opens", () => {
    const c = close(circuitOf("mosfet-switch"), "K");
    const r = dc(c);
    expect(r.components[idOf(c, "T")].mosfet!.vgs).toBeCloseTo((12 * 100) / 110, 2);
    expect(r.components[idOf(c, "H")].current).toBeCloseTo(12 / ((12 * 12) / 5 + 0.1), 3);
    const open = circuitOf("mosfet-switch");
    expect(dc(open).components[idOf(open, "T")].mosfet!.mode).toBe("off");
  });

  it("power-interface-relay: COM = 1 saturates T, pulls in KA and lights H; COM = 0 releases it", () => {
    const c = circuitOf("power-interface-relay");
    const on = simulateMixed(setProp(c, idOf(c, "COM"), "high", true), EMPTY_MIXED_STATE, 1e-3, 1e-3) as MixedOk;
    expect(on.ok).toBe(true);
    expect(on.components[idOf(c, "T")].transistor!.mode).toBe("saturated");
    expect(on.components[idOf(c, "KA")].relay!.closed).toBe(true);
    expect(on.components[idOf(c, "H")].brightness).toBeGreaterThan(0.9);
    expect(on.components[idOf(c, "D")].diode!.mode).toBe("off");
    expect(on.warnings.map((w) => w.code)).not.toContain("bridge-overload");
    const off = simulateMixed(c, on.state, 2e-3, 1e-3) as MixedOk;
    expect(off.components[idOf(c, "KA")].relay!.closed).toBe(false);
    expect(off.components[idOf(c, "H")].current).toBe(0);
  });
});

describe("AC rectifier templates (ideal diodes)", () => {
  const UMAX = 12 * Math.SQRT2;
  // خطوات T / 200 كما في المختبر.
  const run = (c: Circuit, periods: number) => {
    let state = EMPTY_DC_STATE;
    const all: SimulationOk[] = [];
    for (let i = 0; i < periods * 200; i++) {
      const r = simulate(c, { state, dt: 0.02 / 200 });
      if (!r.ok) throw new Error(r.errors[0].message);
      state = r.state;
      all.push(r);
    }
    return all;
  };
  const value = (r: SimulationOk, c: Circuit, label: string) => r.components[idOf(c, label)].reading!.value;

  it("half-wave-rectifier: VD = Umax / π, VA = Umax / 2, and Y2 shows the source", () => {
    const c = circuitOf("half-wave-rectifier");
    const all = run(c, 3);
    const last = all.at(-1)!;
    expect(value(last, c, "VD")).toBeCloseTo(UMAX / Math.PI, 1);
    expect(value(last, c, "VA")).toBeCloseTo(UMAX / 2, 1);
    const y2 = all.slice(-200).map((r) => r.components[idOf(c, "Osc")].scope!.y2!);
    expect(Math.min(...y2)).toBeCloseTo(-UMAX, 1);
  });

  it("bridge-rectifier: VD = 2 Umax / π, VA = 12 V, and the scope never goes negative", () => {
    const c = circuitOf("bridge-rectifier");
    const all = run(c, 3);
    expect(value(all.at(-1)!, c, "VD")).toBeCloseTo((2 * UMAX) / Math.PI, 1);
    expect(value(all.at(-1)!, c, "VA")).toBeCloseTo(12, 1);
    const y1 = all.slice(-200).map((r) => r.components[idOf(c, "Osc")].scope!.y1!);
    expect(Math.min(...y1)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...y1)).toBeCloseTo(UMAX, 1);
    expect(all.at(-1)!.components[idOf(c, "Osc")].scope!.y2).toBeNull();
  });

  it("bridge-rectifier-filter: output near Umax with a ripple of about 1.7 V", () => {
    const c = circuitOf("bridge-rectifier-filter");
    const y1 = run(c, 12)
      .slice(-200)
      .map((r) => r.components[idOf(c, "Osc")].scope!.y1!);
    expect(Math.max(...y1)).toBeCloseTo(UMAX, 1);
    expect(Math.max(...y1) - Math.min(...y1)).toBeGreaterThan(1.2);
    expect(Math.max(...y1) - Math.min(...y1)).toBeLessThan(1.9);
  });
});

describe("transformer templates (Kapp: m = 0.1, Rs = 0.2 Ω, Xs = 0.3 Ω, Rf = 20 kΩ, Xm = 10 kΩ)", () => {
  // خطوات T / 200 كما في المختبر، 6 أدوار حتى يخمد تيار الإقلاع.
  const run = (c: Circuit, periods = 6) => {
    let state = EMPTY_DC_STATE;
    let last!: SimulationOk;
    for (let i = 0; i < periods * 200; i++) {
      const r = simulate(c, { state, dt: 0.02 / 200 });
      if (!r.ok) throw new Error(r.errors[0].message);
      state = r.state;
      last = r;
    }
    return last;
  };
  const read = (r: SimulationOk, c: Circuit, label: string) => r.components[idOf(c, label)].reading!.value;

  it("transformer-principle: U20 = m U1 = 23 V with K open; U2 ≈ 22.5 V on 10 Ω", () => {
    const c = circuitOf("transformer-principle");
    const loaded = run(c);
    expect(read(loaded, c, "V1")).toBeCloseTo(230, 0);
    expect(read(loaded, c, "V2")).toBeCloseTo((23 * 10) / Math.hypot(10.2, 0.3), 1);
    const open = setProp(c, idOf(c, "K"), "closed", false);
    expect(read(run(open), c, "V2")).toBeCloseTo(23, 1);
  });

  it("transformer-no-load-test: W1 reads the iron losses U1² / Rf, A1 the no-load current", () => {
    const c = circuitOf("transformer-no-load-test");
    const r = run(c);
    expect(read(r, c, "W1")).toBeCloseTo(230 ** 2 / 20_000, 1);
    expect(read(r, c, "A1")).toBeCloseTo(230 * Math.sqrt(1 / 4e8 + 1 / 1e8), 3);
    expect(read(r, c, "V2")).toBeCloseTo(23, 1);
  });

  it("transformer-short-circuit-test: I2cc = m U1cc / Zs and W1 ≈ Rs I2cc²", () => {
    const c = circuitOf("transformer-short-circuit-test");
    const r = run(c, 10);
    const i2cc = 2 / Math.hypot(0.2, 0.3);
    expect(read(r, c, "A2")).toBeCloseTo(i2cc, 1);
    expect(read(r, c, "W1")).toBeCloseTo(0.2 * i2cc ** 2 + 20 ** 2 / 20_000, 1);
  });

  it("transformer-load-efficiency: η = P2 / P1 ≈ 93 % and P1 = P2 + Pfer + PJ", () => {
    const c = circuitOf("transformer-load-efficiency");
    const r = run(c);
    const i2 = 23 / Math.hypot(4.2, 0.3);
    const p2 = 4 * i2 ** 2;
    const p1 = p2 + 0.2 * i2 ** 2 + 230 ** 2 / 20_000;
    expect(read(r, c, "W2")).toBeCloseTo(p2, 0);
    expect(read(r, c, "W2") / read(r, c, "W1")).toBeCloseTo(p2 / p1, 2);
    expect(p2 / p1).toBeCloseTo(0.933, 3);
  });
});

describe("thyristor and triac templates (ideal elements)", () => {
  const UMAX = 12 * Math.SQRT2;
  const run = (c: Circuit, periods = 3) => {
    let state = EMPTY_DC_STATE;
    let last!: SimulationOk;
    for (let i = 0; i < periods * 200; i++) {
      // stepTransient كما في المختبر: يحدد بالتنصيف لحظتي القدح والإطفاء.
      const r = stepTransient(c, state, 0.02 / 200);
      if (!r.ok) throw new Error(r.errors[0].message);
      state = r.state;
      last = r;
    }
    return last;
  };
  const read = (r: { components: Record<string, { reading?: { value: number } }> }, c: Circuit, label: string) =>
    r.components[idOf(c, label)].reading!.value;

  it("thyristor-rectifier: Umoy = Umax (1 + cos 60°) / 2π ≈ 4.05 V", () => {
    const c = circuitOf("thyristor-rectifier");
    expect(read(run(c), c, "VD")).toBeCloseTo((UMAX * 1.5) / (2 * Math.PI), 1);
  });

  it("mixed-bridge-rectifier: Umoy = Umax (1 + cos 60°) / π ≈ 8.1 V", () => {
    const c = circuitOf("mixed-bridge-rectifier");
    expect(read(run(c), c, "VD")).toBeCloseTo((UMAX * 1.5) / Math.PI, 1);
  });

  it("triac-dimmer: α = 90° ⇒ Ueff = 230 / √2 and the lamp takes half its power", () => {
    const c = circuitOf("triac-dimmer");
    const r = run(c);
    expect(read(r, c, "VA")).toBeCloseTo(230 / Math.SQRT2, 0);
    expect(r.components[idOf(c, "H")].brightness).toBeCloseTo(0.5, 2);
  });

  it("optotriac-interface: COM = 1 lights the 230 V lamp; COM = 0 keeps it off", () => {
    const c = circuitOf("optotriac-interface");
    const go = (circuit: Circuit) => {
      let state: MixedState = EMPTY_MIXED_STATE;
      let last!: MixedOk;
      for (let i = 1; i <= 600; i++) {
        last = simulateMixed(circuit, state, (i * 0.02) / 200, 0.02 / 200) as MixedOk;
        state = last.state;
      }
      return last;
    };
    expect(go(setProp(c, idOf(c, "COM"), "high", true)).components[idOf(c, "H")].brightness).toBeCloseTo(1, 1);
    expect(go(c).components[idOf(c, "H")].brightness).toBe(0);
  });
});

describe("three-phase templates (230 V / 400 V, 50 Hz)", () => {
  // stepsPerPeriod: 1000 مع وشيعة أو مكثفة، كما في المحرر (maxStep).
  const run = (c: Circuit, periods = 3, stepsPerPeriod = 200) => {
    let state = EMPTY_DC_STATE;
    let last!: SimulationOk;
    for (let i = 0; i < periods * stepsPerPeriod; i++) {
      const r = stepTransient(c, state, 0.02 / stepsPerPeriod);
      if (!r.ok) throw new Error(r.errors[0].message);
      state = r.state;
      last = r;
    }
    return last;
  };
  const read = (r: SimulationOk, c: Circuit, label: string) => r.components[idOf(c, label)].reading!.value;
  // أعداد عقدية صغيرة لحساب المتجهات.
  type Z = [number, number];
  const polar = (m: number, deg: number): Z => [m * Math.cos((deg * Math.PI) / 180), m * Math.sin((deg * Math.PI) / 180)];
  const add = (...zs: Z[]): Z => zs.reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
  const scale = ([a, b]: Z, k: number): Z => [a * k, b * k];
  const abs = ([a, b]: Z) => Math.hypot(a, b);

  it("three-phase-voltages: V = 230 V on each phase and U12 = √3 × V", () => {
    const c = circuitOf("three-phase-voltages");
    const r = run(c);
    for (const v of ["V1", "V2", "V3"]) expect(read(r, c, v)).toBeCloseTo(230, 0);
    expect(read(r, c, "U12")).toBeCloseTo(230 * Math.sqrt(3), 0);
  });

  it("fresnel-voltages: simple voltages 120° apart, line voltages √3 V leading by 30°", () => {
    const c = circuitOf("fresnel-voltages");
    const r = run(c);
    const p = (label: string) => r.components[idOf(c, label)].phasor!;
    const diff = (a: string, b: string) => ((((p(a).phase - p(b).phase + 180) % 360) + 360) % 360) - 180;
    for (const v of ["V1", "V2", "V3"]) expect(p(v).rms).toBeCloseTo(230, 0);
    for (const u of ["U12", "U23", "U31"]) expect(p(u).rms).toBeCloseTo(230 * Math.sqrt(3), 0);
    expect(diff("V2", "V1")).toBeCloseTo(-120, 1);
    expect(diff("V3", "V2")).toBeCloseTo(-120, 1);
    expect(diff("U12", "V1")).toBeCloseTo(30, 1);
    expect(diff("U23", "V2")).toBeCloseTo(30, 1);
    expect(diff("U31", "V3")).toBeCloseTo(30, 1);
  });

  it("star-balanced: I = J = V / R and no current in the neutral", () => {
    const c = circuitOf("star-balanced");
    const r = run(c);
    for (const a of ["A1", "A2", "A3"]) expect(read(r, c, a)).toBeCloseTo(2.3, 2);
    expect(read(r, c, "AN")).toBeLessThan(0.01);
    expect(read(r, c, "VR1")).toBeCloseTo(230, 0);
  });

  it("star-unbalanced: the neutral carries |i1 + i2 + i3|; without it the star point moves (Millman)", () => {
    const c = circuitOf("star-unbalanced");
    const withNeutral = run(c);
    const currents = [polar(2.3, 0), polar(1.15, -120), polar(0.575, -240)];
    expect(read(withNeutral, c, "AN")).toBeCloseTo(abs(add(...currents)), 2);
    // شعاع AN في فرينل هو i1 + i2 + i3 (الأمبيرمتر موجّه من النقطة المشتركة نحو المنبع).
    const [re, im] = add(...currents);
    const an = withNeutral.components[idOf(c, "AN")].phasor!;
    const a1 = withNeutral.components[idOf(c, "A1")].phasor!;
    expect(an.phase - a1.phase).toBeCloseTo((Math.atan2(im, re) * 180) / Math.PI, 1);
    expect(read(withNeutral, c, "VR1")).toBeCloseTo(230, 0);

    const open = setProp(c, idOf(c, "KN"), "closed", false);
    const y = [1 / 100, 1 / 200, 1 / 400];
    const v = [polar(230, 0), polar(230, -120), polar(230, -240)];
    const vO = scale(add(...v.map((vk, k) => scale(vk, y[k]))), 1 / (y[0] + y[1] + y[2]));
    const withoutNeutral = run(open);
    expect(read(withoutNeutral, c, "AN")).toBeLessThan(0.01);
    expect(read(withoutNeutral, c, "VR1")).toBeCloseTo(abs(add(v[0], scale(vO, -1))), 0);
  });

  // الحمولة RL: Z = 50 Ω، cos φ = 0.8، I = 4.6 A، P = √3 U I cos φ، Q = √3 U I sin φ.
  const U = 230 * Math.sqrt(3);
  const I = 230 / 50;
  const P = Math.sqrt(3) * U * I * 0.8;
  const Q = Math.sqrt(3) * U * I * 0.6;
  // أويلر العكسية عند T/1000: أخطاء أقل من 0.5 %.
  const near = (actual: number, expected: number, tolerance = 0.005) =>
    expect(Math.abs(actual - expected)).toBeLessThan(tolerance * Math.abs(expected));
  const watt = (r: SimulationOk, c: Circuit, label: string) => r.components[idOf(c, label)].wattmeter!;

  it("three-phase-power: P1 = V I cos φ, P = 3 P1 = √3 U I cos φ, Q1 = V I sin φ", { timeout: 30000 }, () => {
    const c = circuitOf("three-phase-power");
    const r = run(c, 5, 1000);
    near(read(r, c, "A1"), I);
    near(read(r, c, "U12"), U);
    const w = watt(r, c, "W1");
    near(3 * w.p, P);
    near(3 * w.q!, Q);
    expect(w.phi!).toBeCloseTo((Math.acos(0.8) * 180) / Math.PI, 0);
    near(w.cosPhi, 0.8);
  });

  it("two-wattmeter: P = P1 + P2 and Q = √3 (P1 − P2)", { timeout: 30000 }, () => {
    const c = circuitOf("two-wattmeter");
    const r = run(c, 5, 1000);
    const [p1, p2] = [watt(r, c, "W1").p, watt(r, c, "W2").p];
    const phi = Math.acos(0.8);
    near(p1, U * I * Math.cos(phi - Math.PI / 6));
    near(p2, U * I * Math.cos(phi + Math.PI / 6));
    near(p1 + p2, P);
    near(Math.sqrt(3) * (p1 - p2), Q);
  });

  it("power-factor-correction: P unchanged, Q′ = Q − 3 U² C ω, cos φ′ ≈ 0.95 and a smaller line current", { timeout: 30000 }, () => {
    const c = circuitOf("power-factor-correction");
    const r = run(c, 5, 1000);
    const [p1, p2] = [watt(r, c, "W1").p, watt(r, c, "W2").p];
    const qc = 3 * U * U * 7.2e-6 * 100 * Math.PI;
    near(p1 + p2, P);
    near(Math.sqrt(3) * (p1 - p2), Q - qc, 0.01);
    const cosPhi = P / Math.hypot(P, Q - qc);
    expect(cosPhi).toBeCloseTo(0.95, 2);
    near(read(r, c, "A1"), P / (Math.sqrt(3) * U * cosPhi));
  });

  it("delta-balanced: J = U / R and I = √3 × J", () => {
    const c = circuitOf("delta-balanced");
    const r = run(c);
    const j = (230 * Math.sqrt(3)) / 300;
    for (const p of ["J12", "J23", "J31"]) expect(read(r, c, p)).toBeCloseTo(j, 2);
    for (const a of ["A1", "A2", "A3"]) expect(read(r, c, a)).toBeCloseTo(Math.sqrt(3) * j, 2);
  });
});
