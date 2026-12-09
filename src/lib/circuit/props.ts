import { getDef, type NumberPropDef, type PropDef } from "./catalog";
import type { Circuit, CircuitComponent } from "./model";
import type { Issue } from "./simulate";
import { formatSI } from "./units";

// قواعد قيم الخصائص، واحدة في كل المختبر: لوحة الخصائص (PropertiesPanel)، وقراءة الدارات المحفوظة
// والملفات (storage.ts)، والمحركان (simulate.ts و logic.ts). القيمة غير الصالحة لا تصل إلى المحرك.
// (docs/development-roadmap.md، EB-003)

// «أكبر من 0 Ω»، «أكبر من أو تساوي 1»، «أصغر من 360 °».
const bound = (strict: boolean, above: boolean, value: number, unit: string) =>
  `${above ? (strict ? "أكبر من" : "أكبر من أو تساوي") : strict ? "أصغر من" : "أصغر من أو تساوي"} ${formatSI(value, unit)}`;

// null إن كانت القيمة صالحة، وإلا جملة تذكر الحد ووحدته.
export function checkNumber(def: NumberPropDef, value: number): string | null {
  if (!Number.isFinite(value)) return "القيمة يجب أن تكون عددًا محددًا.";
  if (def.min !== undefined && (def.minExclusive ? value <= def.min : value < def.min)) {
    return `القيمة يجب أن تكون ${bound(!!def.minExclusive, true, def.min, def.unit)}.`;
  }
  if (def.max !== undefined && (def.maxExclusive ? value >= def.max : value > def.max)) {
    return `القيمة يجب أن تكون ${bound(!!def.maxExclusive, false, def.max, def.unit)}.`;
  }
  return null;
}

// نوع القيمة وحدودها معًا (للقيم القادمة من ملف أو من التخزين، وقد تكون من أي نوع).
export function checkProp(def: PropDef, value: unknown): string | null {
  if (def.type === "boolean") return typeof value === "boolean" ? null : "القيمة يجب أن تكون نعم أو لا.";
  if (typeof value !== "number") return "القيمة يجب أن تكون عددًا.";
  return checkNumber(def, value);
}

// الخصائص غير الصالحة في عنصر، مع سبب كل منها.
export function invalidProps(c: Pick<CircuitComponent, "kind" | "props">): { def: PropDef; problem: string }[] {
  return getDef(c.kind).props.flatMap((def) => {
    const problem = checkProp(def, c.props[def.key]);
    return problem ? [{ def, problem }] : [];
  });
}

// خطأ يوقف المحرك إن كان في الدارة عنصر بقيمة غير صالحة (null إن كانت كل القيم صالحة).
export function invalidPropsIssue(circuit: Circuit): Issue | null {
  const bad = circuit.components.flatMap((c) => invalidProps(c).map((p) => ({ c, ...p })));
  if (bad.length === 0) return null;
  return {
    code: "invalid-prop",
    message: `قيم غير صالحة: ${bad.map(({ c, def, problem }) => `${c.label} (${def.label}): ${problem}`).join(" ")} عدّلها لتشغيل الدارة.`,
    componentIds: [...new Set(bad.map(({ c }) => c.id))],
  };
}
