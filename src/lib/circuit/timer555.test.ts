import { describe, expect, it } from "vitest";
import { computeNets, setProp, terminalPoints, type Circuit } from "./model";
import { EMPTY_DC_STATE, simulate, stepTransient, type DcState, type SimulationOk } from "./simulate";
import { buildCircuit, type Builder } from "./templates/build";

// المؤقت NE555 في (0, 0). مرابطه: TRIG (-4,-2)، THR (-4,0)، DIS (-4,2)، OUT (4,-2)، RST (4,0)، CV (4,2)،
// VCC (0,-4)، GND (0,4). المولد على اليسار، خط التغذية في y = -8، والأرضي في y = 14.
// الحمولة: مقاومة 1 kΩ بين OUT و GND. CV غير موصول.
type Options = { volts?: number; resetToGround?: boolean };

function skeleton(b: Builder, { volts = 12, resetToGround = false }: Options) {
  b.add("dc_source", -14, 0, { vertical: true, props: { voltage: volts } });
  const timer = b.add("timer555", 0, 0);
  b.wire([-14, -2], [-14, -8], [6, -8]);
  b.wire([-14, 2], [-14, 14], [12, 14]);
  b.wire([0, -4], [0, -8]);
  b.wire([0, 4], [0, 14]);
  // RST بـ VCC (عادي) أو بـ GND (تصفير دائم). يقطع سلك المخرج دون أن يتصل به.
  if (resetToGround) b.wire([4, 0], [6, 0], [6, 14]);
  else b.wire([4, 0], [6, 0], [6, -8]);
  b.add("resistor", 10, 5, { vertical: true, props: { resistance: 1000 } });
  b.wire([4, -2], [10, -2], [10, 3]);
  b.wire([10, 7], [10, 14]);
  return timer;
}

// النظام غير المستقر: VCC — R1 — DIS — R2 — (THR, TRIG, C) — GND.
function astable(r1: number, r2: number, c: number, options: Options = {}) {
  let ids = { timer: "", cap: "" };
  const circuit = buildCircuit((b) => {
    const timer = skeleton(b, options);
    b.add("resistor", -8, -5, { vertical: true, label: "R1", props: { resistance: r1 } });
    b.wire([-8, -8], [-8, -7]);
    b.wire([-8, -3], [-8, 2], [-4, 2]);
    b.add("resistor", -8, 5, { vertical: true, label: "R2", props: { resistance: r2 } });
    b.wire([-8, 2], [-8, 3]);
    b.wire([-8, 7], [-6, 7]);
    b.wire([-6, 7], [-6, -2], [-4, -2]);
    b.wire([-6, 0], [-4, 0]);
    const cap = b.add("capacitor", -6, 10, { vertical: true, props: { capacitance: c } });
    b.wire([-6, 7], [-6, 8]);
    b.wire([-6, 12], [-6, 14]);
    ids = { timer, cap };
  });
  return { circuit, ...ids };
}

// النظام أحادي الاستقرار: VCC — R — (THR, DIS, C) — GND، و TRIG مسحوب إلى VCC بـ 10 kΩ
// ويُنزل إلى GND بزر ضاغط.
function monostable(r: number, c: number) {
  let ids = { timer: "", cap: "", button: "" };
  const circuit = buildCircuit((b) => {
    const timer = skeleton(b, {});
    b.add("resistor", -8, -5, { vertical: true, label: "R", props: { resistance: r } });
    b.wire([-8, -8], [-8, -7]);
    b.wire([-8, -3], [-8, 0], [-4, 0]);
    b.wire([-8, 0], [-8, 2], [-4, 2]);
    const cap = b.add("capacitor", -8, 10, { vertical: true, props: { capacitance: c } });
    b.wire([-8, 2], [-8, 8]);
    b.wire([-8, 12], [-8, 14]);
    // TRIG يقطع سلك R دون أن يتصل به.
    b.wire([-4, -2], [-11, -2]);
    b.add("resistor", -11, -5, { vertical: true, label: "Rp", props: { resistance: 10_000 } });
    b.wire([-11, -8], [-11, -7]);
    b.wire([-11, -3], [-11, -2]);
    const button = b.add("push_button", -11, 4, { vertical: true });
    b.wire([-11, -2], [-11, 2]);
    b.wire([-11, 6], [-11, 14]);
    ids = { timer, cap, button };
  });
  return { circuit, ...ids };
}

const ok = (r: ReturnType<typeof simulate>): SimulationOk => {
  if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("\n"));
  return r;
};

type Sample = { t: number; out: number; uc: number };

// يتقدم بخطوات dt ويسجل توتر المخرج وتوتر المكثفة بعد كل خطوة.
function run(circuit: Circuit, ids: { timer: string; cap: string }, seconds: number, options: { dt?: number; state?: DcState; t0?: number; refine?: boolean } = {}) {
  const { dt = 1e-3, refine = true, t0 = 0 } = options;
  let state = options.state ?? EMPTY_DC_STATE;
  const samples: Sample[] = [];
  const steps = Math.round(seconds / dt);
  for (let i = 1; i <= steps; i++) {
    const r = ok(refine ? stepTransient(circuit, state, dt) : simulate(circuit, { state, dt }));
    state = r.state;
    samples.push({ t: t0 + i * dt, out: r.components[ids.timer].voltage, uc: r.components[ids.cap].voltage });
  }
  return { samples, state };
}

const edges = (samples: Sample[], rising: boolean) =>
  samples.filter((s, i) => i > 0 && (rising ? samples[i - 1].out < 6 && s.out >= 6 : samples[i - 1].out >= 6 && s.out < 6)).map((s) => s.t);

describe("NE555", () => {
  it("wires the test circuits as intended", () => {
    const { circuit } = monostable(100_000, 10e-6);
    const nets = computeNets(circuit);
    const timer = circuit.components.find((c) => c.kind === "timer555")!;
    const [trig, thr, dis] = terminalPoints(timer);
    expect(nets.netOf(thr)).toBe(nets.netOf(dis));
    expect(nets.netOf(trig)).not.toBe(nets.netOf(thr));
  });

  describe("astable", () => {
    // R1 = 10 kΩ، R2 = 68 kΩ، C = 10 µF.
    const r1 = 10_000;
    const r2 = 68_000;
    const c = 10e-6;
    const { circuit, timer, cap } = astable(r1, r2, c);
    const { samples } = run(circuit, { timer, cap }, 5);
    const rises = edges(samples, true);
    const falls = edges(samples, false);

    it("oscillates at f = 1 / (ln2 · (R1 + 2 R2) · C) ≈ 1.44 / ((R1 + 2 R2) · C)", () => {
      expect(rises.length).toBeGreaterThanOrEqual(3);
      // الدورة الأولى أطول (المكثفة تبدأ من 0 V)، فنقيس بين جبهات لاحقة.
      const period = (rises.at(-1)! - rises[1]) / (rises.length - 2);
      const expected = Math.LN2 * (r1 + 2 * r2) * c;
      expect(Math.abs(period - expected) / expected).toBeLessThan(0.005);
    });

    it("stays high ln2 · (R1 + R2) · C and low ln2 · R2 · C", () => {
      const fall = falls.find((t) => t > rises[1])!;
      const high = fall - rises[1];
      const low = rises[2] - fall;
      expect(high).toBeCloseTo(Math.LN2 * (r1 + r2) * c, 2);
      expect(low).toBeCloseTo(Math.LN2 * r2 * c, 2);
    });

    it("swings the capacitor between ⅓ VCC and ⅔ VCC", () => {
      const later = samples.filter((s) => s.t > rises[1]);
      expect(Math.max(...later.map((s) => s.uc))).toBeCloseTo(8, 1);
      expect(Math.min(...later.map((s) => s.uc))).toBeCloseTo(4, 1);
      // المخرج يتأرجح بين 0 و VCC (تقريبًا: مقاومة المخرج 1 Ω أمام حمولة 1 kΩ).
      expect(Math.max(...later.map((s) => s.out))).toBeGreaterThan(11.9);
      expect(Math.min(...later.map((s) => s.out))).toBeLessThan(0.01);
    });

    it("finds the exact switching instant inside a long step", () => {
      // خطوة واحدة من 5 ms تبدأ والمكثفة عند 7.99 V تشحن عبر R1 + R2:
      // تبلغ ⅔ VCC = 8 V بعد t* = (R1 + R2) C · ln(4.01 / 4)، ثم تفرغ عبر R2 بقية الخطوة.
      const dt = 5e-3;
      const start: DcState = { capVoltage: { [cap]: 7.99 }, indCurrent: {}, latch: { [timer]: true } };
      const tStar = (r1 + r2) * c * Math.log(4.01 / 4);
      const exact = 8 * Math.exp(-(dt - tStar) / (r2 * c));
      const refined = ok(stepTransient(circuit, start, dt));
      expect(refined.state.latch?.[timer]).toBe(false);
      expect(Math.abs(refined.state.capVoltage[cap] - exact)).toBeLessThan(0.002);
      // دون تحديد اللحظة يُعتبر الانقلاب حادثًا طوال الخطوة: خطأ بعشرات الميليفولط.
      const coarse = ok(simulate(circuit, { state: start, dt }));
      expect(Math.abs(coarse.state.capVoltage[cap] - exact)).toBeGreaterThan(0.02);
    });

    it("reports what happens inside the timer", () => {
      const r = ok(simulate(circuit, { state: EMPTY_DC_STATE, dt: 1e-3 }));
      // عند التشغيل المكثفة فارغة: TRIG < ⅓ VCC ⇒ Q = 1، المخرج عالٍ، المفرّغ مفتوح.
      expect(r.components[timer].timer).toMatchObject({ trigger: true, threshold: false, reset: false, q: true, discharge: false });
      expect(r.components[timer].timer?.voltages.highThreshold).toBeCloseTo(8, 3);
      expect(r.components[timer].timer?.voltages.lowThreshold).toBeCloseTo(4, 3);
      expect(r.components[timer].reading?.text).toContain("OUT");
      expect(r.state.latch?.[timer]).toBe(true);
    });

    it("has no steady state: a plain DC solve warns that it oscillates", () => {
      const r = ok(simulate(circuit));
      expect(r.warnings.map((w) => w.code)).toContain("timer-unstable");
    });
  });

  describe("monostable", () => {
    // R = 100 kΩ، C = 10 µF ⇒ T = ln3 · R · C ≈ 1.1 R C ≈ 1.1 s.
    const r = 100_000;
    const c = 10e-6;
    const { circuit, timer, cap, button } = monostable(r, c);

    it("waits with OUT low until triggered", () => {
      const { samples } = run(circuit, { timer, cap }, 0.5);
      expect(samples.every((s) => s.out < 0.01 && s.uc < 0.01)).toBe(true);
    });

    it("stays high for T = ln3 · R · C after a short press, then returns low", () => {
      const idle = run(circuit, { timer, cap }, 0.5);
      const pressed = setProp(circuit, button, "pressed", true);
      const press = run(pressed, { timer, cap }, 0.01, { state: idle.state, t0: 0.5 });
      expect(press.samples.at(-1)!.out).toBeGreaterThan(11.9);
      const after = run(circuit, { timer, cap }, 2, { state: press.state, t0: 0.51 });
      const fall = edges([...press.samples, ...after.samples], false)[0];
      expect(fall - 0.5).toBeCloseTo(Math.log(3) * r * c, 2);
      // بعد النبضة: المفرّغ يفرغ المكثفة والمؤقت ينتظر ضغطة جديدة.
      expect(after.samples.at(-1)!.out).toBeLessThan(0.01);
      expect(after.samples.at(-1)!.uc).toBeLessThan(0.01);
    });
  });

  it("holds OUT low while RST is tied to GND", () => {
    const { circuit, timer, cap } = astable(10_000, 68_000, 10e-6, { resetToGround: true });
    const { samples, state } = run(circuit, { timer, cap }, 1);
    expect(samples.every((s) => s.out < 0.01)).toBe(true);
    expect(ok(simulate(circuit, { state, dt: 1e-3 })).components[timer].timer?.reset).toBe(true);
  });

  it("warns about unconnected TRIG, THR and RST", () => {
    const circuit = buildCircuit((b) => {
      b.add("dc_source", -14, 0, { vertical: true });
      b.add("timer555", 0, 0);
      b.wire([-14, -2], [-14, -8], [0, -8], [0, -4]);
      b.wire([-14, 2], [-14, 14], [0, 14], [0, 4]);
    });
    const r = ok(simulate(circuit));
    const warning = r.warnings.find((w) => w.code === "timer-floating");
    expect(warning?.message).toContain("TRIG");
    expect(warning?.message).toContain("THR");
    expect(warning?.message).toContain("RST");
  });

  it("warns when the supply is outside 4.5–16 V", () => {
    const { circuit } = astable(10_000, 68_000, 10e-6, { volts: 3 });
    const r = ok(simulate(circuit, { state: EMPTY_DC_STATE, dt: 1e-3 }));
    expect(r.warnings.map((w) => w.code)).toContain("timer-supply");
  });
});
