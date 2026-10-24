import { describe, expect, it } from "vitest";
import { DRAFT_LESSONS } from "../../curriculum/draft-data";
import { EMPTY_LOGIC_STATE, simulateLogic, type LogicOk, type LogicState } from "../logic";
import { setProp, type Circuit } from "../model";
import { runCircuit } from "../run";
import { EMPTY_DC_STATE, simulate, type DcState, type SimulationOk } from "../simulate";
import { parseCircuit, serializeCircuit } from "../storage";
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
      const bad = run.result.warnings.filter((w) => w.code === "logic-floating" || w.code === "shorted-component");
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
