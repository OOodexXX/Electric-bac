import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG, COMPONENT_KINDS, type SimulationSupport } from "./catalog";
import { runCircuit } from "./run";
import { buildCircuit } from "./templates/build";

// EB-005 (docs/development-roadmap.md، 5.4): الطالب يعرف قبل أن يضع العنصر هل يُحاكى، ولماذا لا يُحاكى إن
// لم يكن كذلك، وجدول الدعم في docs/lab-elements.md يبقى مطابقًا للكتالوج.

const doc = readFileSync(fileURLToPath(new URL("../../../docs/lab-elements.md", import.meta.url)), "utf8");
// صفوف الجداول التي فيها معرّف عنصر: العنصر | المعرّف | المحرك | الخصائص | ما يعرضه | النموذج وحدوده
const rows = doc
  .split("\n")
  .filter((line) => line.startsWith("|") && /^\|[^|]*\|\s*`[a-z0-9_]+`\s*\|/.test(line))
  .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
const row = (kind: string) => rows.find((cells) => cells[1] === `\`${kind}\``)!;
const ENGINE: Record<SimulationSupport, string> = { dc: "كهربائي", logic: "منطقي", planned: "غير محاكى بعد" };

describe("element support", () => {
  it("gives a reason for every element not simulated yet, and only for those", () => {
    for (const kind of COMPONENT_KINDS) {
      const def = CATALOG[kind];
      expect(def.plannedReason !== undefined, kind).toBe(def.simulation === "planned");
    }
  });

  it("names the element and its reason when a run is refused", () => {
    const c = buildCircuit((b) => {
      b.add("async_motor", 0, 0, { label: "M1" });
      b.add("opamp", 10, 0, { label: "AO1" });
      b.add("resistor", 20, 0, { label: "R1" });
    });
    const r = runCircuit(c);
    expect(r.result.ok).toBe(false);
    if (r.result.ok) return;
    const message = r.result.errors[0].message;
    expect(message).toContain("M1، AO1");
    expect(message).toContain(CATALOG.async_motor.plannedReason);
    expect(message).toContain(CATALOG.opamp.plannedReason);
    expect(message).not.toContain("R1");
  });
});

describe("docs/lab-elements.md", () => {
  it("lists every catalog element exactly once", () => {
    expect(rows.map((cells) => cells[1].replaceAll("`", "")).sort()).toEqual([...COMPONENT_KINDS].sort());
  });

  it("gives each element its engine, name and French name", () => {
    for (const kind of COMPONENT_KINDS) {
      const [name, , engine] = row(kind);
      expect(engine, kind).toBe(ENGINE[CATALOG[kind].simulation]);
      expect(name, kind).toContain(CATALOG[kind].label);
      expect(name, kind).toContain(CATALOG[kind].french);
    }
  });

  it("names every property of each element", () => {
    for (const kind of COMPONENT_KINDS) {
      const props = row(kind)[3];
      if (CATALOG[kind].props.length === 0) expect(props, kind).toBe("—");
      for (const p of CATALOG[kind].props) expect(props, `${kind}.${p.key}`).toContain(p.label);
    }
  });

  it("gives the same reason as the lab for elements not simulated yet", () => {
    for (const kind of COMPONENT_KINDS) {
      const reason = CATALOG[kind].plannedReason;
      if (reason) expect(row(kind)[5], kind).toContain(reason);
    }
  });
});
