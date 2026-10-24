import { describe, expect, it } from "vitest";
import { splitBidi } from "./bidi";

const ltr = (text: string) => splitBidi(text).flatMap((p) => (typeof p === "string" ? [] : [p.ltr]));

describe("splitBidi", () => {
  it("isolates formulas and units inside Arabic text", () => {
    expect(ltr("هنا τ = 10 kΩ × 220 µF")).toEqual(["10 kΩ × 220 µF"]);
    expect(ltr("القيمة T = 1 دائمًا")).toEqual(["T = 1"]);
  });

  it("keeps balanced parentheses inside the formula", () => {
    expect(ltr("والتردد f = 1.44 / ((R1 + 2 R2) × C1)، أي")).toEqual(["f = 1.44 / ((R1 + 2 R2) × C1)"]);
    expect(ltr("المكثفة C2 (10 nF) على")).toEqual(["C2 (10 nF)"]);
  });

  it("leaves a closing parenthesis opened in the Arabic text outside the formula", () => {
    expect(ltr("مدة محددة (حوالي 1.1 s) ثم")).toEqual(["1.1 s"]);
    expect(ltr("تبدأ كبيرة (E / R1) ثم")).toEqual(["E / R1"]);
  });

  it("loses no text", () => {
    const text = "يشتعل المصباح (حوالي 1.1 s) ثم f = 1.44 / ((R1 + 2 R2) × C1) و (E / R1).";
    expect(splitBidi(text).map((p) => (typeof p === "string" ? p : p.ltr)).join("")).toBe(text);
  });
});
