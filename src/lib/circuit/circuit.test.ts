import { describe, expect, it } from "vitest";
import { CATALOG, COMPONENT_KINDS, getDef } from "./catalog";
import {
  addComponent,
  addWire,
  computeNets,
  editorReducer,
  emptyCircuit,
  initHistory,
  moveComponent,
  removeItems,
  rotateComponent,
  rotatePoint,
  routeL,
  setProp,
  snapOntoWire,
  terminalPoints,
  type Circuit,
} from "./model";
import { parseCircuit, serializeCircuit } from "./storage";
import { formatSI, parseSI } from "./units";

const sortWires = (c: Circuit) =>
  c.wires.map((w) => `${w.a.x},${w.a.y}-${w.b.x},${w.b.y}`).sort();

describe("units", () => {
  it.each([
    ["4.7k", 4700],
    ["100u", 100e-6],
    ["100µ", 100e-6],
    ["10m", 0.01],
    ["2,5", 2.5],
    ["1M", 1e6],
    ["12 V", 12],
    [".5", 0.5],
  ])("parseSI(%s) = %d", (text, value) => {
    expect(parseSI(text, text.endsWith("V") ? "V" : "")).toBeCloseTo(value, 12);
  });

  it.each(["", "abc", "1..2", "5x", "k"])("rejects %j", (text) => {
    expect(parseSI(text)).toBeNull();
  });

  it.each([
    [4700, "Ω", "4.7 kΩ"],
    [100e-6, "F", "100 µF"],
    [0.01, "H", "10 mH"],
    [12, "V", "12 V"],
    [0, "Ω", "0 Ω"],
    [999.96, "Ω", "1 kΩ"],
    [0.1, "", "100 m"],
  ])("formatSI(%d, %s) = %s", (value, unit, text) => {
    expect(formatSI(value, unit)).toBe(text);
  });
});

describe("catalog", () => {
  it("marks the logic elements (gates, flip-flops, counter, register, clock) as logic", () => {
    expect(COMPONENT_KINDS.filter((k) => CATALOG[k].simulation === "logic").sort()).toEqual(
      ["and_gate", "clock", "counter4", "d_flipflop", "jk_flipflop", "logic_input", "logic_probe", "nand_gate", "nor_gate", "not_gate", "or_gate", "rs_latch", "rsh_flipflop", "shift_register4", "t_flipflop", "xor_gate"].sort(),
    );
  });

  it("gives every element at least one terminal with unique names", () => {
    for (const kind of COMPONENT_KINDS) {
      const names = getDef(kind).terminals.map((t) => t.name);
      expect(names.length, kind).toBeGreaterThan(0);
      expect(new Set(names).size, kind).toBe(names.length);
    }
  });

  it("keeps every terminal inside the element box (with the lead margin)", () => {
    for (const [kind, def] of Object.entries(CATALOG)) {
      for (const t of def.terminals) {
        const px = t.x * 20;
        const py = t.y * 20;
        expect(px >= def.box.x - 1 && px <= def.box.x + def.box.w + 1, `${kind}.${t.name} x`).toBe(true);
        expect(py >= def.box.y - 1 && py <= def.box.y + def.box.h + 1, `${kind}.${t.name} y`).toBe(true);
      }
    }
  });

  it("marks exactly the elements the DC engine computes as dc", () => {
    const supported = COMPONENT_KINDS.filter((k) => CATALOG[k].simulation === "dc").sort();
    expect(supported).toEqual(
      ["ac_source", "ammeter", "capacitor", "darlington", "dc_source", "diode", "gate_driver", "ground", "inductor", "lamp", "led", "nmos", "npn", "optotriac", "oscilloscope", "push_button", "relay", "resistor", "rheostat", "switch", "thyristor", "three_phase_source", "timer555", "transformer", "triac", "voltmeter", "wattmeter", "zener"].sort(),
    );
  });
});

describe("geometry", () => {
  it("rotates a point a quarter turn clockwise each step", () => {
    expect(rotatePoint({ x: 2, y: 0 }, 1)).toEqual({ x: 0, y: 2 });
    expect(rotatePoint({ x: 2, y: 0 }, 2)).toEqual({ x: -2, y: 0 });
    expect(rotatePoint({ x: 2, y: 0 }, 3)).toEqual({ x: 0, y: -2 });
  });

  it("places terminals relative to the component", () => {
    const c = addComponent(emptyCircuit(), "resistor", { x: 10, y: 5 });
    expect(terminalPoints(c.components[0])).toEqual([
      { x: 8, y: 5 },
      { x: 12, y: 5 },
    ]);
  });

  it("routes a wire as an L: horizontal then vertical", () => {
    expect(routeL({ x: 0, y: 0 }, { x: 3, y: 4 })).toEqual([
      [{ x: 0, y: 0 }, { x: 3, y: 0 }],
      [{ x: 3, y: 0 }, { x: 3, y: 4 }],
    ]);
    expect(routeL({ x: 0, y: 0 }, { x: 0, y: 0 })).toEqual([]);
  });
});

describe("editing", () => {
  it("pastes a copied component with its values in one undoable step", () => {
    let h = initHistory();
    h = editorReducer(h, { type: "add", kind: "resistor", at: { x: 0, y: 0 } });
    h = editorReducer(h, { type: "setProp", id: "c1", key: "resistance", value: 4700 });
    const source = h.present.components[0];
    h = editorReducer(h, { type: "add", kind: source.kind, at: { x: 0, y: 4 }, rotation: 1, props: { ...source.props } });
    const pasted = h.present.components[1];
    expect(pasted.props.resistance).toBe(4700);
    expect(pasted.rotation).toBe(1);
    expect(pasted.label).not.toBe(source.label);
    expect(pasted.id).not.toBe(source.id);
    h = editorReducer(h, { type: "undo" });
    expect(h.present.components).toHaveLength(1);
  });

  it("numbers labels per prefix", () => {
    let c = emptyCircuit();
    c = addComponent(c, "resistor", { x: 0, y: 0 });
    c = addComponent(c, "resistor", { x: 0, y: 4 });
    c = addComponent(c, "capacitor", { x: 0, y: 8 });
    expect(c.components.map((x) => x.label)).toEqual(["R1", "R2", "C1"]);
  });

  it("splits an existing wire where a new wire ends on it (T junction)", () => {
    let c = addWire(emptyCircuit(), { x: 0, y: 0 }, { x: 10, y: 0 });
    c = addWire(c, { x: 5, y: 0 }, { x: 5, y: 5 });
    expect(sortWires(c)).toEqual(["0,0-5,0", "5,0-10,0", "5,0-5,5"].sort());
    const nets = computeNets(c);
    expect(nets.netOf({ x: 0, y: 0 })).toBe(nets.netOf({ x: 5, y: 5 }));
    expect(nets.junctions).toEqual([{ x: 5, y: 0 }]);
  });

  it("does not connect two wires that only cross", () => {
    let c = addWire(emptyCircuit(), { x: 0, y: 5 }, { x: 10, y: 5 });
    c = addWire(c, { x: 5, y: 0 }, { x: 5, y: 10 });
    const nets = computeNets(c);
    expect(nets.netOf({ x: 0, y: 5 })).not.toBe(nets.netOf({ x: 5, y: 0 }));
  });

  it("connects a wire to a terminal it passes through", () => {
    let c = addComponent(emptyCircuit(), "resistor", { x: 5, y: 0 }); // terminals (3,0) and (7,0)
    c = addWire(c, { x: 3, y: -4 }, { x: 3, y: 4 });
    expect(sortWires(c)).toEqual(["3,-4-3,0", "3,0-3,4"].sort());
  });

  it("routes a new wire around a component body instead of shorting it", () => {
    // R1 at (20,8): body spans x 18..22 on row 8. A wire from its right end (22,8)
    // to (17,14) must not run back along row 8 over the resistor.
    let c = addComponent(emptyCircuit(), "resistor", { x: 20, y: 8 });
    c = addWire(c, { x: 22, y: 8 }, { x: 17, y: 14 });
    expect(sortWires(c)).toEqual(["22,8-22,14", "17,14-22,14"].sort());
    const nets = computeNets(c);
    expect(nets.netOf({ x: 18, y: 8 })).not.toBe(nets.netOf({ x: 22, y: 8 }));
  });

  it("inserts a component dropped onto a wire instead of leaving the wire under it", () => {
    let c = addWire(emptyCircuit(), { x: 0, y: 0 }, { x: 20, y: 0 });
    c = addComponent(c, "dc_source", { x: 10, y: 0 }); // terminals (8,0) and (12,0)
    expect(sortWires(c)).toEqual(["0,0-8,0", "12,0-20,0"].sort());
    const nets = computeNets(c);
    expect(nets.netOf({ x: 0, y: 0 })).toBe(nets.netOf({ x: 8, y: 0 }));
    expect(nets.netOf({ x: 8, y: 0 })).not.toBe(nets.netOf({ x: 12, y: 0 }));
  });

  it("inserts a component moved onto a wire", () => {
    let c = addComponent(emptyCircuit(), "resistor", { x: 10, y: 10 });
    c = addWire(c, { x: 0, y: 0 }, { x: 20, y: 0 });
    c = moveComponent(c, c.components[0].id, { x: 10, y: 0 });
    expect(sortWires(c)).toEqual(["0,0-8,0", "12,0-20,0"].sort());
  });

  it("still lets the student draw a deliberate short across a component", () => {
    let c = addComponent(emptyCircuit(), "resistor", { x: 10, y: 0 });
    c = addWire(c, { x: 8, y: 0 }, { x: 12, y: 0 });
    expect(c.wires).toHaveLength(1);
  });

  it("keeps the horizontal-first route when nothing is in the way", () => {
    const c = addWire(emptyCircuit(), { x: 0, y: 0 }, { x: 3, y: 4 });
    expect(sortWires(c)).toEqual(["0,0-3,0", "3,0-3,4"].sort());
  });

  it("keeps wires attached when a component moves", () => {
    let c = addComponent(emptyCircuit(), "resistor", { x: 0, y: 0 }); // terminals (-2,0) (2,0)
    c = addWire(c, { x: 2, y: 0 }, { x: 6, y: 0 });
    c = moveComponent(c, c.components[0].id, { x: 0, y: 3 }); // right terminal now (2,3)
    const nets = computeNets(c);
    expect(nets.netOf({ x: 2, y: 3 })).toBe(nets.netOf({ x: 6, y: 0 }));
    for (const w of c.wires) expect(w.a.x === w.b.x || w.a.y === w.b.y).toBe(true);
  });

  it("keeps wires attached when a component rotates", () => {
    let c = addComponent(emptyCircuit(), "resistor", { x: 0, y: 0 });
    c = addWire(c, { x: 2, y: 0 }, { x: 6, y: 0 });
    c = rotateComponent(c, c.components[0].id); // right terminal now (0,2)
    expect(c.components[0].rotation).toBe(1);
    const nets = computeNets(c);
    expect(nets.netOf({ x: 0, y: 2 })).toBe(nets.netOf({ x: 6, y: 0 }));
  });

  it("removes components and wires by id and edits props", () => {
    let c = addComponent(emptyCircuit(), "switch", { x: 0, y: 0 });
    c = addWire(c, { x: 2, y: 0 }, { x: 5, y: 0 });
    const sw = c.components[0].id;
    c = setProp(c, sw, "closed", true);
    expect(c.components[0].props.closed).toBe(true);
    c = removeItems(c, [sw, c.wires[0].id]);
    expect(c.components).toEqual([]);
    expect(c.wires).toEqual([]);
  });
});

describe("history", () => {
  it("undoes and redoes, and a new edit clears redo", () => {
    let h = initHistory();
    h = editorReducer(h, { type: "add", kind: "lamp", at: { x: 0, y: 0 } });
    h = editorReducer(h, { type: "add", kind: "lamp", at: { x: 0, y: 4 } });
    h = editorReducer(h, { type: "undo" });
    expect(h.present.components).toHaveLength(1);
    h = editorReducer(h, { type: "redo" });
    expect(h.present.components).toHaveLength(2);
    h = editorReducer(h, { type: "undo" });
    h = editorReducer(h, { type: "add", kind: "resistor", at: { x: 5, y: 0 } });
    expect(h.future).toEqual([]);
  });

  it("ignores edits that change nothing", () => {
    const h = initHistory();
    expect(editorReducer(h, { type: "wire", from: { x: 1, y: 1 }, to: { x: 1, y: 1 } })).toBe(h);
    expect(editorReducer(h, { type: "undo" })).toBe(h);
  });
});

describe("storage", () => {
  it("round-trips a circuit", () => {
    let c = addComponent(emptyCircuit(), "dc_source", { x: 0, y: 0 });
    c = addWire(c, { x: 2, y: 0 }, { x: 4, y: 3 });
    expect(parseCircuit(serializeCircuit(c))).toEqual(c);
  });

  it.each([
    ["not json", "{"],
    ["wrong version", JSON.stringify({ ...emptyCircuit(), version: 2 })],
    ["unknown kind", JSON.stringify({ ...emptyCircuit(), components: [{ id: "c1", kind: "flux_capacitor", label: "X", x: 0, y: 0, rotation: 0, props: {} }] })],
    ["bad prop", JSON.stringify({ ...emptyCircuit(), components: [{ id: "c1", kind: "resistor", label: "R1", x: 0, y: 0, rotation: 0, props: { resistance: "1k" } }] })],
    ["bad wire", JSON.stringify({ ...emptyCircuit(), wires: [{ id: "w1", a: { x: 0.5, y: 0 }, b: { x: 1, y: 0 } }] })],
  ])("rejects %s", (_, json) => {
    expect(parseCircuit(json)).toBeNull();
  });

  it("fills a prop added after the circuit was saved with its default", () => {
    const json = JSON.stringify({ ...emptyCircuit(), nextId: 2, components: [{ id: "c1", kind: "diode", label: "D1", x: 0, y: 0, rotation: 0, props: {} }] });
    expect(parseCircuit(json)?.components[0].props).toEqual({ threshold: 0.7, maxCurrent: 1 });
  });
});

describe("snapOntoWire", () => {
  // حلقة: مقاومة في الأعلى، ثم سلك عمودي على اليسار (x = -6) وسلك أفقي في الأسفل (y = 6).
  const loop = () => {
    let c = addComponent(emptyCircuit(), "resistor", { x: 0, y: 0 });
    c = addWire(c, { x: -2, y: 0 }, { x: -6, y: 6 });
    c = addWire(c, { x: 2, y: 0 }, { x: 6, y: 6 });
    return addWire(c, { x: -6, y: 6 }, { x: 6, y: 6 });
  };
  const place = (c: Circuit, at: { x: number; y: number }) => {
    const snap = snapOntoWire(c, "dc_source", at);
    return { snap, circuit: addComponent(c, "dc_source", snap.at, snap.rotation) };
  };
  const inserted = (c: Circuit) => {
    const nets = computeNets(c);
    const [t1, t2] = terminalPoints(c.components.at(-1)!);
    // الطرفان في عقدتين مختلفتين: المولد مُدرج في السلك وليس مقصورًا به.
    expect(nets.netOf(t1)).not.toBe(nets.netOf(t2));
  };

  it("keeps a placement that already sits on the wire", () => {
    const { snap, circuit } = place(loop(), { x: 0, y: 6 });
    expect(snap).toEqual({ at: { x: 0, y: 6 }, rotation: 0 });
    inserted(circuit);
  });

  it("rotates an element dropped across a vertical wire", () => {
    const { snap, circuit } = place(loop(), { x: -6, y: 3 });
    expect(snap).toEqual({ at: { x: -6, y: 3 }, rotation: 1 });
    inserted(circuit);
  });

  it("shifts an element dropped one row off the wire", () => {
    // جسم المولد أعلى من خانة، فسلك الصف السابق يقع تحته.
    const { snap, circuit } = place(loop(), { x: 0, y: 7 });
    expect(snap).toEqual({ at: { x: 0, y: 6 }, rotation: 0 });
    inserted(circuit);
  });

  it("leaves elements away from wires alone", () => {
    expect(snapOntoWire(loop(), "dc_source", { x: 0, y: 12 })).toEqual({ at: { x: 0, y: 12 }, rotation: 0 });
  });
});
