import { defaultProps, getDef, isComponentKind } from "./catalog";
import type { Circuit, CircuitComponent, Point, Rotation, Wire } from "./model";
import { checkProp } from "./props";

// حفظ الدارة في متصفح الطالب، وقراءة ملفات الدارات. الملف المستورد مدخل غير موثوق: يُفحص كله قبل أن
// يصل إلى المحرر، وأي بيانات تالفة أو قديمة تُرفض برسالة مفهومة بدل أن تكسر المحرر أو تجمّده.
// (docs/development-roadmap.md، EB-004)

export const STORAGE_KEY = "kahraba.lab.circuit";
// نسخة من دارة محفوظة تعذر تحميلها، حتى لا تضيع حين يحفظ المحرر لوحته الفارغة مكانها.
export const REJECTED_KEY = "kahraba.lab.circuit.rejected";

// حدود ملف الدارة. أكبر قالب فيه 14 عنصرًا و 44 سلكًا، فهذه الحدود واسعة جدًا لدارة حقيقية، لكنها
// تمنع ملفًا متعمدًا من استهلاك الذاكرة أو إبطاء التحرير (بعض عمليات المحرر تمر على كل الأسلاك مع
// كل النقاط). حجم الحساب نفسه يحده المحرك (MAX_UNKNOWNS في simulate.ts).
export const CIRCUIT_LIMITS = {
  bytes: 2 * 1024 * 1024,
  components: 500,
  wires: 2000,
  // |x| و |y| بوحدات الشبكة. خلفية اللوحة نحو ±1000.
  coordinate: 10_000,
  // طول المعرّف والتسمية.
  text: 40,
  nextId: 1_000_000_000,
};
export const TOO_LARGE = "الملف أكبر من 2 MB، وهذا أكبر بكثير من أي دارة.";

export type ReadResult = { ok: true; circuit: Circuit } | { ok: false; error: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isCoordinate = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) <= CIRCUIT_LIMITS.coordinate;
const isText = (v: unknown, allowEmpty = false): v is string =>
  typeof v === "string" && v.length <= CIRCUIT_LIMITS.text && (allowEmpty || v.length > 0);
const readPoint = (v: unknown): Point | null => (isObject(v) && isCoordinate(v.x) && isCoordinate(v.y) ? { x: v.x, y: v.y } : null);

// عنصر نظيف: الحقول المعروفة فقط، والخصائص المعروفة لنوعه فقط. خاصية أضيفت إلى نوع العنصر بعد حفظ
// الدارة (مثلًا عتبة الثنائي) تأخذ قيمتها الافتراضية، حتى لا تُرفض دارة الطالب القديمة كلها.
function readComponent(v: unknown, index: number): CircuitComponent | string {
  const name = isObject(v) && isText(v.label) ? `العنصر ${v.label}` : `العنصر رقم ${index + 1}`;
  if (!isObject(v)) return `${name}: بياناته غير صالحة.`;
  if (!isText(v.id) || !isText(v.label, true)) return `${name}: معرّفه أو اسمه غير صالح.`;
  if (!isComponentKind(v.kind)) return `${name}: نوعه غير معروف.`;
  if (!isCoordinate(v.x) || !isCoordinate(v.y)) return `${name}: موضعه خارج اللوحة.`;
  if (v.rotation !== 0 && v.rotation !== 1 && v.rotation !== 2 && v.rotation !== 3) return `${name}: اتجاهه غير صالح.`;
  if (!isObject(v.props)) return `${name}: خصائصه غير صالحة.`;
  const saved = v.props;
  const props = defaultProps(v.kind);
  for (const def of getDef(v.kind).props) {
    const value = Object.hasOwn(saved, def.key) ? saved[def.key] : props[def.key];
    const problem = checkProp(def, value);
    if (problem) return `${name}، «${def.label}»: ${problem}`;
    props[def.key] = value as number | boolean;
  }
  return { id: v.id, kind: v.kind, label: v.label, x: v.x, y: v.y, rotation: v.rotation as Rotation, props };
}

function readWire(v: unknown, index: number): Wire | string {
  const name = `السلك رقم ${index + 1}`;
  if (!isObject(v) || !isText(v.id)) return `${name}: بياناته غير صالحة.`;
  const a = readPoint(v.a);
  const b = readPoint(v.b);
  if (!a || !b) return `${name}: طرفاه خارج اللوحة أو غير صالحين.`;
  if (a.x === b.x && a.y === b.y) return `${name}: طوله صفر.`;
  if (a.x !== b.x && a.y !== b.y) return `${name}: يجب أن يكون أفقيًا أو عموديًا.`;
  return { id: v.id, a, b };
}

export function readCircuit(json: string): ReadResult {
  const fail = (error: string): ReadResult => ({ ok: false, error });
  if (json.length > CIRCUIT_LIMITS.bytes) return fail(TOO_LARGE);
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return fail("الملف ليس بصيغة JSON صحيحة، فلا يمكن قراءته.");
  }
  if (!isObject(data) || !Array.isArray(data.components) || !Array.isArray(data.wires)) {
    return fail("الملف لا يحتوي دارة من مختبر كهرباء باك.");
  }
  if (data.version !== 1) return fail(`إصدار الملف (${String(data.version).slice(0, 20)}) غير مدعوم.`);
  if (data.components.length > CIRCUIT_LIMITS.components) {
    return fail(`عدد العناصر (${data.components.length}) أكبر من الحد (${CIRCUIT_LIMITS.components}).`);
  }
  if (data.wires.length > CIRCUIT_LIMITS.wires) return fail(`عدد الأسلاك (${data.wires.length}) أكبر من الحد (${CIRCUIT_LIMITS.wires}).`);
  if (!Number.isSafeInteger(data.nextId) || (data.nextId as number) < 1 || (data.nextId as number) > CIRCUIT_LIMITS.nextId) {
    return fail("عدّاد المعرّفات (nextId) في الملف غير صالح.");
  }

  const components: CircuitComponent[] = [];
  for (const [i, raw] of data.components.entries()) {
    const c = readComponent(raw, i);
    if (typeof c === "string") return fail(c);
    components.push(c);
  }
  const wires: Wire[] = [];
  for (const [i, raw] of data.wires.entries()) {
    const w = readWire(raw, i);
    if (typeof w === "string") return fail(w);
    wires.push(w);
  }

  // المعرّفات فريدة بين العناصر والأسلاك معًا (الحذف والتحديد يعتمدان عليها).
  const ids = new Set<string>();
  for (const { id } of [...components, ...wires]) {
    if (ids.has(id)) return fail(`المعرّف «${id}» مكرر في الملف.`);
    ids.add(id);
  }
  // المحرر يعطي المعرّفات c<n> و w<n> من nextId: نرفعه فوق أكبرها حتى لا يتكرر معرّف عند الإضافة.
  const used = [...ids].map((id) => /^[cw](\d+)$/.exec(id)?.[1]).filter((n) => n !== undefined).map(Number);
  if (used.some((n) => n >= CIRCUIT_LIMITS.nextId)) return fail("في الملف معرّف برقم كبير جدًا.");
  const nextId = Math.max(data.nextId as number, ...used.map((n) => n + 1));

  return { ok: true, circuit: { version: 1, components, wires, nextId } };
}

// للاستعمال البسيط (الاختبارات، القوالب): الدارة أو null.
export function parseCircuit(json: string): Circuit | null {
  const r = readCircuit(json);
  return r.ok ? r.circuit : null;
}

export function serializeCircuit(c: Circuit): string {
  return JSON.stringify(c);
}
