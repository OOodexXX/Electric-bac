import { describe, expect, it } from "vitest";
import { splitBidi } from "./bidi";

const ltr = (text: string) => splitBidi(text).flatMap((p) => (typeof p === "string" ? [] : [p.ltr]));

describe("splitBidi", () => {
  it("isolates formulas and units inside Arabic text", () => {
    expect(ltr("هنا τ = 10 kΩ × 220 µF")).toEqual(["τ = 10 kΩ × 220 µF"]);
    expect(ltr("القيمة T = 1 دائمًا")).toEqual(["T = 1"]);
  });

  it("keeps Greek letters, roots and degrees inside the formula", () => {
    expect(ltr("كل مقدار x = X √2 sin(ωt + φ) شعاع")).toEqual(["x = X √2 sin(ωt + φ)"]);
    expect(ltr("طوله √3 × V تقريبًا، ومتقدم بـ 30° عن")).toEqual(["√3 × V", "30°"]);
    expect(ltr("يحمل الحيادي الفرق: I_N = i1 + i2 + i3 ≠ 0.")).toEqual(["I_N = i1 + i2 + i3 ≠ 0"]);
    expect(ltr("سعة كل مكثفة: C = P (tan φ − tan φ′) / (3 U² ω).")).toEqual(["C = P (tan φ − tan φ′) / (3 U² ω)"]);
    expect(ltr("تقدم Q_C = −3 U² C ω، فتعوض")).toEqual(["Q_C = −3 U² C ω"]);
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
