import { describe, expect, it } from "vitest";
import { COMPONENT_KINDS } from "./catalog";
import { computeNets, editorReducer, emptyCircuit, initHistory, type Circuit, type EditorAction, type Rotation } from "./model";
import { runCircuit } from "./run";
import { CIRCUIT_LIMITS, readCircuit, serializeCircuit, TOO_LARGE } from "./storage";

// EB-004 (docs/development-roadmap.md): ملف الدارة المستورد مدخل غير موثوق. يُفحص كله، ويُرفض برسالة
// مفهومة، ولا يصل منه إلى المحرر إلا ما يعرفه النموذج.

const resistor = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  kind: "resistor",
  label: "R1",
  x: 0,
  y: 0,
  rotation: 0,
  props: { resistance: 1000 },
  ...over,
});
const wire = (over: Record<string, unknown> = {}) => ({ id: "w2", a: { x: 2, y: 0 }, b: { x: 6, y: 0 }, ...over });
const file = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 1, nextId: 3, components: [resistor()], wires: [wire()], ...over });
const errorOf = (json: string) => {
  const r = readCircuit(json);
  return r.ok ? null : r.error;
};

describe("readCircuit rejects with a clear reason", () => {
  it.each([
    ["text that is not JSON", "{", "ليس بصيغة JSON"],
    ["JSON that is not a circuit", JSON.stringify([1, 2]), "لا يحتوي دارة"],
    ["a circuit without wires", JSON.stringify({ version: 1, nextId: 1, components: [] }), "لا يحتوي دارة"],
    ["an unknown version", file({ version: 2 }), "إصدار الملف (2)"],
    ["an invalid nextId", file({ nextId: 0 }), "nextId"],
    ["a non-integer nextId", file({ nextId: 1.5 }), "nextId"],
    ["a huge nextId", file({ nextId: 1e20 }), "nextId"],
    ["an unknown kind", file({ components: [resistor({ kind: "flux_capacitor" })] }), "العنصر R1: نوعه غير معروف"],
    ["a position off the board", file({ components: [resistor({ x: 1e6 })] }), "العنصر R1: موضعه خارج اللوحة"],
    ["a non-integer position", file({ components: [resistor({ y: 0.5 })] }), "موضعه خارج اللوحة"],
    ["an invalid rotation", file({ components: [resistor({ rotation: 4 })] }), "اتجاهه غير صالح"],
    ["an over-long label", file({ components: [resistor({ label: "R".repeat(41) })] }), "العنصر رقم 1: معرّفه أو اسمه غير صالح"],
    ["props that are not an object", file({ components: [resistor({ props: [] })] }), "خصائصه غير صالحة"],
    ["a property of the wrong type", file({ components: [resistor({ props: { resistance: "1k" } })] }), "«المقاومة»: القيمة يجب أن تكون عددًا"],
    ["a property out of its bounds", file({ components: [resistor({ props: { resistance: 0 } })] }), "العنصر R1، «المقاومة»: القيمة يجب أن تكون أكبر من 0 Ω."],
    ["a wire off the board", file({ wires: [wire({ b: { x: 2, y: 20_000 } })] }), "السلك رقم 1: طرفاه خارج اللوحة"],
    ["a diagonal wire", file({ wires: [wire({ b: { x: 6, y: 3 } })] }), "السلك رقم 1: يجب أن يكون أفقيًا أو عموديًا"],
    ["a zero-length wire", file({ wires: [wire({ b: { x: 2, y: 0 } })] }), "السلك رقم 1: طوله صفر"],
    ["a duplicate id", file({ wires: [wire({ id: "c1" })] }), "المعرّف «c1» مكرر"],
    ["an id with a huge number", file({ wires: [wire({ id: "w9999999999" })] }), "برقم كبير جدًا"],
  ])("%s", (_, json, reason) => {
    expect(errorOf(json)).toContain(reason);
  });

  it("refuses a file over 2 MB before parsing it", () => {
    const huge = file({ padding: "x".repeat(CIRCUIT_LIMITS.bytes) });
    expect(errorOf(huge)).toBe(TOO_LARGE);
  });

  it("refuses more components or wires than the limits", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => resistor({ id: `c${i + 1}`, label: `R${i + 1}`, x: (i % 100) * 6, y: Math.floor(i / 100) * 4 }));
    expect(errorOf(file({ components: many(CIRCUIT_LIMITS.components + 1), wires: [] }))).toContain("عدد العناصر");
    const wires = Array.from({ length: CIRCUIT_LIMITS.wires + 1 }, (_, i) => wire({ id: `w${i + 2}`, a: { x: 0, y: i }, b: { x: 1, y: i } }));
    expect(errorOf(file({ wires }))).toContain("عدد الأسلاك");
  });
});

describe("readCircuit keeps only what the model knows", () => {
  it("drops unknown fields and unknown properties", () => {
    const r = readCircuit(file({ extra: { big: [1, 2, 3] }, components: [resistor({ color: "red", props: { resistance: 47, bogus: 1 } })], wires: [wire({ note: "x" })] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.circuit).toEqual({
      version: 1,
      nextId: 3,
      components: [{ id: "c1", kind: "resistor", label: "R1", x: 0, y: 0, rotation: 0, props: { resistance: 47 } }],
      wires: [{ id: "w2", a: { x: 2, y: 0 }, b: { x: 6, y: 0 } }],
    });
  });

  it("raises nextId above the ids in use, so a new element never reuses one", () => {
    const r = readCircuit(file({ nextId: 1, components: [resistor({ id: "c7" })] }));
    expect(r.ok && r.circuit.nextId).toBe(8);
  });

  it("reads a circuit at the size limits quickly", () => {
    const components = Array.from({ length: CIRCUIT_LIMITS.components }, (_, i) =>
      resistor({ id: `c${i + 1}`, label: `R${i + 1}`, x: (i % 100) * 6, y: Math.floor(i / 100) * 4 }),
    );
    const wires = Array.from({ length: CIRCUIT_LIMITS.wires }, (_, i) => wire({ id: `w${i + 2000}`, a: { x: -50, y: i }, b: { x: -40, y: i } }));
    const json = file({ nextId: 9000, components, wires });
    expect(json.length).toBeLessThan(CIRCUIT_LIMITS.bytes);
    const start = performance.now();
    const r = readCircuit(json);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // المحرر يحسب الاتصالات عند كل رسم، والمحرك يرفض دارة بهذا الحجم برسالة بدل أن يجمّد الصفحة.
    computeNets(r.circuit);
    const run = runCircuit(r.circuit);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(!run.result.ok && run.result.errors.map((e) => e.code)).toEqual(["too-large"]);
  });
});

describe("the editor never saves a circuit the reader would refuse", () => {
  // سلسلة عشوائية (ببذرة ثابتة) من عمليات المحرر: إضافة، تحريك، تدوير، أسلاك، حذف، تراجع.
  // بعد كل عملية تُقرأ الدارة المحفوظة كما هي، وإلا ضاع عمل الطالب عند إعادة تحميل الصفحة.
  it("after 300 random edits", () => {
    let seed = 42;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)];
    // + 0 يحوّل -0 إلى 0 (JSON يكتب -0 صفرًا، وهي النقطة نفسها في الشبكة).
    const point = () => ({ x: Math.round(random() * 40 - 20) + 0, y: Math.round(random() * 30 - 15) + 0 });
    let h = initHistory();
    for (let i = 0; i < 300; i++) {
      const c: Circuit = h.present;
      const ids = [...c.components.map((x) => x.id), ...c.wires.map((w) => w.id)];
      const comp = c.components.length ? pick(c.components) : null;
      const actions: EditorAction[] = [
        { type: "add", kind: pick(COMPONENT_KINDS), at: point(), rotation: pick([0, 1, 2, 3] as Rotation[]) },
        { type: "wire", from: point(), to: point() },
      ];
      if (comp) actions.push({ type: "move", id: comp.id, to: point() }, { type: "rotate", id: comp.id });
      if (ids.length) actions.push({ type: "remove", ids: [pick(ids)] });
      actions.push({ type: "undo" });
      h = editorReducer(h, pick(actions));
      const r = readCircuit(serializeCircuit(h.present));
      if (!r.ok) throw new Error(`step ${i}: ${r.error}`);
      expect(r.circuit).toEqual(h.present);
    }
    expect(h.present).not.toEqual(emptyCircuit());
  });
});
