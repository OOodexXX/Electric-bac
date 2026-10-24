import { defaultProps, getDef, isComponentKind } from "./catalog";
import type { Circuit, CircuitComponent, Point, Wire } from "./model";

// حفظ الدارة في متصفح الطالب. أي بيانات تالفة أو قديمة تُرفض بدل أن تكسر المحرر.

export const STORAGE_KEY = "kahraba.lab.circuit";

const isInt = (v: unknown): v is number => Number.isInteger(v);
const isPoint = (v: unknown): v is Point =>
  typeof v === "object" && v !== null && isInt((v as Point).x) && isInt((v as Point).y);

function isComponent(v: unknown): v is CircuitComponent {
  if (typeof v !== "object" || v === null) return false;
  const c = v as CircuitComponent;
  if (typeof c.id !== "string" || typeof c.label !== "string") return false;
  if (!isComponentKind(c.kind) || !isInt(c.x) || !isInt(c.y)) return false;
  if (![0, 1, 2, 3].includes(c.rotation)) return false;
  if (typeof c.props !== "object" || c.props === null) return false;
  return getDef(c.kind).props.every((p) =>
    p.type === "number"
      ? typeof c.props[p.key] === "number" && Number.isFinite(c.props[p.key])
      : typeof c.props[p.key] === "boolean",
  );
}

const isWire = (v: unknown): v is Wire =>
  typeof v === "object" && v !== null && typeof (v as Wire).id === "string" && isPoint((v as Wire).a) && isPoint((v as Wire).b);

// خاصية أضيفت إلى عنصر بعد حفظ الدارة (مثلًا عتبة الثنائي) تأخذ قيمتها الافتراضية،
// حتى لا تُرفض دارة الطالب القديمة كلها.
function withDefaults(v: unknown): unknown {
  if (typeof v !== "object" || v === null) return v;
  const c = v as CircuitComponent;
  if (!isComponentKind(c.kind) || typeof c.props !== "object" || c.props === null) return v;
  return { ...c, props: { ...defaultProps(c.kind), ...c.props } };
}

export function parseCircuit(json: string): Circuit | null {
  try {
    const data = JSON.parse(json) as Circuit;
    if (data?.version !== 1 || !isInt(data.nextId)) return null;
    if (!Array.isArray(data.components)) return null;
    data.components = data.components.map(withDefaults) as CircuitComponent[];
    if (!data.components.every(isComponent)) return null;
    if (!Array.isArray(data.wires) || !data.wires.every(isWire)) return null;
    return data;
  } catch {
    return null;
  }
}

export function serializeCircuit(c: Circuit): string {
  return JSON.stringify(c);
}
