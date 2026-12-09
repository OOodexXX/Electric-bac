import { defaultProps, getDef, GRID, type ComponentKind } from "./catalog";

// نموذج الدارة: عناصر على نقاط الشبكة، وأسلاك مستقيمة (أفقية أو عمودية) بين نقاط الشبكة.
// نقطتان متصلتان كهربائيًا إذا ربطهما سلك أو التقتا في النقطة نفسها.

export type Point = { x: number; y: number };
export type Rotation = 0 | 1 | 2 | 3; // عدد أرباع الدورة في اتجاه عقارب الساعة

export type PropValue = number | boolean;

export type CircuitComponent = {
  id: string;
  kind: ComponentKind;
  label: string;
  x: number;
  y: number;
  rotation: Rotation;
  props: Record<string, PropValue>;
};

export type Wire = { id: string; a: Point; b: Point };

export type Circuit = {
  version: 1;
  components: CircuitComponent[];
  wires: Wire[];
  nextId: number;
};

export function emptyCircuit(): Circuit {
  return { version: 1, components: [], wires: [], nextId: 1 };
}

// ---------- هندسة ----------

export const samePoint = (p: Point, q: Point) => p.x === q.x && p.y === q.y;
export const pointKey = (p: Point) => `${p.x},${p.y}`;

export function rotatePoint(p: Point, rotation: Rotation): Point {
  let { x, y } = p;
  for (let i = 0; i < rotation; i++) [x, y] = [-y, x];
  // تجنب -0 حتى تبقى المقارنات والمفاتيح ثابتة.
  return { x: x + 0, y: y + 0 };
}

export function terminalPoints(c: Pick<CircuitComponent, "kind" | "x" | "y" | "rotation">): Point[] {
  return getDef(c.kind).terminals.map((t) => {
    const r = rotatePoint(t, c.rotation);
    return { x: c.x + r.x, y: c.y + r.y };
  });
}

// النقاط الداخلية لسلك (بدون الطرفين). السلك أفقي أو عمودي دائمًا.
function strictlyInside(w: Wire, p: Point): boolean {
  if (w.a.x === w.b.x && p.x === w.a.x) {
    return p.y > Math.min(w.a.y, w.b.y) && p.y < Math.max(w.a.y, w.b.y);
  }
  if (w.a.y === w.b.y && p.y === w.a.y) {
    return p.x > Math.min(w.a.x, w.b.x) && p.x < Math.max(w.a.x, w.b.x);
  }
  return false;
}

// مسار على شكل L: أفقي ثم عمودي.
export function routeL(from: Point, to: Point): [Point, Point][] {
  if (samePoint(from, to)) return [];
  if (from.x === to.x || from.y === to.y) return [[from, to]];
  const corner = { x: to.x, y: from.y };
  return [
    [from, corner],
    [corner, to],
  ];
}

// مستطيل جسم العنصر بوحدات الشبكة بعد الدوران.
function bodyRect(c: Pick<CircuitComponent, "kind" | "x" | "y" | "rotation">) {
  const { box } = getDef(c.kind);
  const corners = [
    rotatePoint({ x: box.x, y: box.y }, c.rotation),
    rotatePoint({ x: box.x + box.w, y: box.y + box.h }, c.rotation),
  ];
  const xs = corners.map((p) => c.x + p.x / GRID);
  const ys = corners.map((p) => c.y + p.y / GRID);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

// طول الجزء من القطعة الذي يمر داخل جسم العنصر (0 إذا لمسته في نقطة فقط).
function overlapLength([a, b]: [Point, Point], r: ReturnType<typeof bodyRect>): number {
  if (a.y === b.y) {
    if (a.y <= r.y0 || a.y >= r.y1) return 0;
    return Math.max(0, Math.min(Math.max(a.x, b.x), r.x1) - Math.max(Math.min(a.x, b.x), r.x0));
  }
  if (a.x <= r.x0 || a.x >= r.x1) return 0;
  return Math.max(0, Math.min(Math.max(a.y, b.y), r.y1) - Math.max(Math.min(a.y, b.y), r.y0));
}

// يختار بين مساري L (أفقي أولًا أو عمودي أولًا) المسار الذي لا يمر فوق أجسام العناصر،
// حتى لا يقصر السلك عنصرًا دون أن يلاحظ الطالب.
export function routeWire(c: Circuit, from: Point, to: Point): [Point, Point][] {
  const horizontalFirst = routeL(from, to);
  if (horizontalFirst.length < 2) return horizontalFirst;
  const verticalFirst = routeL(from, { x: from.x, y: to.y }).concat(routeL({ x: from.x, y: to.y }, to));
  const cost = (route: [Point, Point][]) =>
    route.reduce((sum, seg) => sum + c.components.reduce((s, comp) => s + overlapLength(seg, bodyRect(comp)), 0), 0);
  return cost(verticalFirst) < cost(horizontalFirst) ? verticalFirst : horizontalFirst;
}

// ---------- العمليات (كلها نقية: تُرجع دارة جديدة) ----------

function takeId(c: Circuit, prefix: string): [string, Circuit] {
  return [`${prefix}${c.nextId}`, { ...c, nextId: c.nextId + 1 }];
}

function nextLabel(c: Circuit, prefix: string): string {
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  const used = c.components
    .map((comp) => pattern.exec(comp.label)?.[1])
    .filter(Boolean)
    .map(Number);
  return `${prefix}${used.length ? Math.max(...used) + 1 : 1}`;
}

// props: قيم تُنسخ فوق القيم الافتراضية (لصق عنصر منسوخ بقيمه).
export function addComponent(
  c: Circuit,
  kind: ComponentKind,
  at: Point,
  rotation: Rotation = 0,
  props?: Record<string, PropValue>,
): Circuit {
  const [id, next] = takeId(c, "c");
  const component: CircuitComponent = {
    id,
    kind,
    label: nextLabel(c, getDef(kind).prefix),
    x: at.x,
    y: at.y,
    rotation,
    props: { ...defaultProps(kind), ...props },
  };
  return absorbWiresUnder(normalizeWires({ ...next, components: [...next.components, component] }), id);
}

// عند وضع عنصر فوق سلك: جزء السلك الواقع بين طرفي العنصر وتحت جسمه يُحذف،
// فيصبح العنصر مُدخلًا في السلك بدل أن يكون مقصورًا به.
// لا تُطبق على الأسلاك التي يرسمها الطالب بنفسه (addWire)، حتى يبقى رسم دارة قصيرة ممكنًا عمدًا.
function absorbWiresUnder(c: Circuit, id: string): Circuit {
  const comp = c.components.find((x) => x.id === id);
  if (!comp) return c;
  const terminals = terminalPoints(comp);
  const isTerminal = (p: Point) => terminals.some((t) => samePoint(t, p));
  const body = bodyRect(comp);
  const wires = c.wires.filter(
    (w) => !(isTerminal(w.a) && isTerminal(w.b) && overlapLength([w.a, w.b], body) > 0),
  );
  return wires.length === c.wires.length ? c : { ...c, wires };
}

// تغيير موضع أو دوران عنصر. أطراف الأسلاك المتصلة به تتبعه، ويُعاد توجيهها على شكل L إن لزم.
function relocate(c: Circuit, id: string, update: Partial<Pick<CircuitComponent, "x" | "y" | "rotation">>): Circuit {
  const old = c.components.find((comp) => comp.id === id);
  if (!old) return c;
  const moved = { ...old, ...update };
  const before = terminalPoints(old);
  const after = terminalPoints(moved);

  const follow = (p: Point) => {
    const i = before.findIndex((t) => samePoint(t, p));
    return i === -1 ? p : after[i];
  };

  let next: Circuit = { ...c, components: c.components.map((comp) => (comp.id === id ? moved : comp)), wires: [] };
  for (const w of c.wires) {
    const a = follow(w.a);
    const b = follow(w.b);
    const segments = routeWire(next, a, b);
    segments.forEach(([p, q], i) => {
      if (i === 0) {
        next.wires.push({ id: w.id, a: p, b: q });
      } else {
        const [wid, n] = takeId(next, "w");
        next = { ...n, wires: [...n.wires, { id: wid, a: p, b: q }] };
      }
    });
  }
  return absorbWiresUnder(normalizeWires(next), id);
}

export function moveComponent(c: Circuit, id: string, to: Point, rotation?: Rotation): Circuit {
  return relocate(c, id, rotation === undefined ? { x: to.x, y: to.y } : { x: to.x, y: to.y, rotation });
}

function onWire(w: Wire, p: Point): boolean {
  return samePoint(w.a, p) || samePoint(w.b, p) || strictlyInside(w, p);
}

// عند إسقاط عنصر ذي طرفين فوق سلك دون أن يقع طرفاه عليه (سلك عمودي والعنصر أفقي،
// أو العنصر منزاح بخانة واحدة)، يُقترح موضع قريب يقع فيه طرفاه وما بينهما على السلك،
// فيُدرج العنصر في السلك بدل أن يبقى فوقه دون اتصال. إن لم يمر سلك تحت العنصر يبقى كما هو.
// يستعملها المحرّر فقط؛ القوالب تضع عناصرها في مواضع دقيقة.
export function snapOntoWire(
  c: Circuit,
  kind: ComponentKind,
  at: Point,
  rotation: Rotation = 0,
): { at: Point; rotation: Rotation } {
  const keep = { at, rotation };
  if (getDef(kind).terminals.length !== 2) return keep;
  const covered = (p: Point, r: Rotation) => {
    const [t1, t2] = terminalPoints({ kind, x: p.x, y: p.y, rotation: r });
    const dx = Math.sign(t2.x - t1.x);
    const dy = Math.sign(t2.y - t1.y);
    const steps = Math.abs(t2.x - t1.x) + Math.abs(t2.y - t1.y);
    for (let i = 0; i <= steps; i++) {
      const q = { x: t1.x + dx * i, y: t1.y + dy * i };
      // السلك في اتجاه العنصر نفسه، لا سلك يقطعه.
      if (!c.wires.some((w) => onWire(w, q) && (dx === 0 ? w.a.x === w.b.x : w.a.y === w.b.y))) return false;
    }
    return true;
  };
  const crossed = c.wires.some((w) => overlapLength([w.a, w.b], bodyRect({ kind, x: at.x, y: at.y, rotation })) > 0);
  if (!crossed || covered(at, rotation)) return keep;
  const turned = (rotation ^ 1) as Rotation;
  // الإزاحة عمودية على محور العنصر.
  const shifts = (r: Rotation): Point[] =>
    r % 2 === 0 ? [{ x: 0, y: -1 }, { x: 0, y: 1 }] : [{ x: -1, y: 0 }, { x: 1, y: 0 }];
  const candidates = [
    ...shifts(rotation).map((d) => ({ at: { x: at.x + d.x, y: at.y + d.y }, rotation })),
    { at, rotation: turned },
    ...shifts(turned).map((d) => ({ at: { x: at.x + d.x, y: at.y + d.y }, rotation: turned })),
  ];
  return candidates.find((k) => covered(k.at, k.rotation)) ?? keep;
}

export function rotateComponent(c: Circuit, id: string): Circuit {
  const comp = c.components.find((x) => x.id === id);
  if (!comp) return c;
  return relocate(c, id, { rotation: ((comp.rotation + 1) % 4) as Rotation });
}

export function addWire(c: Circuit, from: Point, to: Point): Circuit {
  let next = c;
  for (const [a, b] of routeWire(c, from, to)) {
    const [id, n] = takeId(next, "w");
    next = { ...n, wires: [...n.wires, { id, a, b }] };
  }
  return next === c ? c : normalizeWires(next);
}

export function removeItems(c: Circuit, ids: string[]): Circuit {
  const set = new Set(ids);
  return {
    ...c,
    components: c.components.filter((x) => !set.has(x.id)),
    wires: c.wires.filter((w) => !set.has(w.id)),
  };
}

export function setProp(c: Circuit, id: string, key: string, value: PropValue): Circuit {
  return {
    ...c,
    components: c.components.map((comp) =>
      comp.id === id ? { ...comp, props: { ...comp.props, [key]: value } } : comp,
    ),
  };
}

// يقسم الأسلاك عند كل نقطة اتصال تقع في وسطها (طرف سلك آخر أو طرف عنصر)،
// ويحذف الأسلاك المعدومة الطول والمكررة. هكذا يصبح كل اتصال على شكل T اتصالًا حقيقيًا.
export function normalizeWires(c: Circuit): Circuit {
  const anchors: Point[] = [
    ...c.wires.flatMap((w) => [w.a, w.b]),
    ...c.components.flatMap((comp) => terminalPoints(comp)),
  ];

  let next: Circuit = { ...c, wires: [] };
  const seen = new Set<string>();

  for (const w of c.wires) {
    const cuts = anchors
      .filter((p) => strictlyInside(w, p))
      .sort((p, q) => (w.a.x === w.b.x ? p.y - q.y : p.x - q.x));
    const ascending = w.a.x === w.b.x ? w.a.y <= w.b.y : w.a.x <= w.b.x;
    const [start, end] = ascending ? [w.a, w.b] : [w.b, w.a];
    const points = [start, ...dedupePoints(cuts), end];

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (samePoint(a, b)) continue;
      const key = [pointKey(a), pointKey(b)].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      if (next.wires.some((x) => x.id === w.id)) {
        const [id, n] = takeId(next, "w");
        next = { ...n, wires: [...n.wires, { id, a, b }] };
      } else {
        next.wires.push({ id: w.id, a, b });
      }
    }
  }
  return next;
}

function dedupePoints(points: Point[]): Point[] {
  return points.filter((p, i) => points.findIndex((q) => samePoint(p, q)) === i);
}

// ---------- الاتصالات ----------

export type Nets = {
  // معرف العقدة (net) التي تنتمي إليها نقطة.
  netOf: (p: Point) => string;
  // نقاط يلتقي فيها 3 اتصالات أو أكثر، تُرسم عليها نقطة لحام.
  junctions: Point[];
};

// الدارات لا تُعدَّل في مكانها (كل عملية تُرجع دارة جديدة)، فنحفظ نتيجة كل دارة:
// المحاكاة مع الزمن تطلبها مئات المرات للدارة نفسها.
const netsCache = new WeakMap<Circuit, Nets>();

export function computeNets(c: Circuit): Nets {
  let nets = netsCache.get(c);
  if (!nets) {
    nets = buildNets(c);
    netsCache.set(c, nets);
  }
  return nets;
}

function buildNets(c: Circuit): Nets {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let root = k;
    while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!;
    parent.set(k, root);
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const degree = new Map<string, number>();
  const bump = (p: Point) => degree.set(pointKey(p), (degree.get(pointKey(p)) ?? 0) + 1);

  for (const w of c.wires) {
    union(pointKey(w.a), pointKey(w.b));
    bump(w.a);
    bump(w.b);
  }
  for (const comp of c.components) terminalPoints(comp).forEach(bump);

  const junctions = [...degree.entries()]
    .filter(([, n]) => n >= 3)
    .map(([k]) => {
      const [x, y] = k.split(",").map(Number);
      return { x, y };
    });

  return { netOf: (p) => find(pointKey(p)), junctions };
}

// ---------- السجل (تراجع / إعادة) ----------

export type EditorAction =
  | { type: "add"; kind: ComponentKind; at: Point; rotation?: Rotation; props?: Record<string, PropValue> }
  | { type: "move"; id: string; to: Point; rotation?: Rotation }
  | { type: "rotate"; id: string }
  | { type: "wire"; from: Point; to: Point }
  | { type: "remove"; ids: string[] }
  | { type: "setProp"; id: string; key: string; value: PropValue }
  | { type: "load"; circuit: Circuit }
  // مثل load لكن يُسجَّل في السجل، فيمكن التراجع عنه (فتح قالب مثلًا).
  | { type: "replace"; circuit: Circuit }
  | { type: "undo" }
  | { type: "redo" };

export type History = { past: Circuit[]; present: Circuit; future: Circuit[] };

const HISTORY_LIMIT = 100;

export function initHistory(circuit: Circuit = emptyCircuit()): History {
  return { past: [], present: circuit, future: [] };
}

function apply(c: Circuit, action: EditorAction): Circuit {
  switch (action.type) {
    case "add":
      return addComponent(c, action.kind, action.at, action.rotation, action.props);
    case "move":
      return moveComponent(c, action.id, action.to, action.rotation);
    case "rotate":
      return rotateComponent(c, action.id);
    case "wire":
      return addWire(c, action.from, action.to);
    case "remove":
      return removeItems(c, action.ids);
    case "setProp":
      return setProp(c, action.id, action.key, action.value);
    case "replace":
      return action.circuit;
    default:
      return c;
  }
}

export function editorReducer(h: History, action: EditorAction): History {
  if (action.type === "undo") {
    if (h.past.length === 0) return h;
    return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
  }
  if (action.type === "redo") {
    if (h.future.length === 0) return h;
    return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
  }
  if (action.type === "load") return initHistory(action.circuit);

  const next = apply(h.present, action);
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}
