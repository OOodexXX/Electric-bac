"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { GRID, getDef, type ComponentKind } from "@/lib/circuit/catalog";
import {
  computeNets,
  editorReducer,
  initHistory,
  rotatePoint,
  routeWire,
  samePoint,
  snapOntoWire,
  terminalPoints,
  type Circuit,
  type CircuitComponent,
  type Point,
  type PropValue,
  type Rotation,
} from "@/lib/circuit/model";
import {
  clockFrequencies,
  EMPTY_LOGIC_STATE,
  nextClockEdge,
  simulateLogic,
  type LogicState,
  type LogicValue,
} from "@/lib/circuit/logic";
import { simulateMixed, type MixedState } from "@/lib/circuit/mixed";
import { SWITCHING } from "@/lib/circuit/switching";
import { isMixedCircuit, runCircuit } from "@/lib/circuit/run";
import { EMPTY_DC_STATE, stepTransient, type ComponentResult, type DcState, type Issue } from "@/lib/circuit/simulate";
import { parseCircuit, serializeCircuit, STORAGE_KEY } from "@/lib/circuit/storage";
import { formatSI } from "@/lib/circuit/units";
import { FlowControls, FlowLayer, maxCurrent, TARGET_SPEED, type FlowMode } from "./CurrentFlow";
import {
  AnalogChart,
  analogSignals,
  appendAnalogSample,
  appendSample,
  LogicControls,
  TimingDiagram,
  timelineSignals,
  type AnalogSample,
  type Sample,
} from "./LogicTimeline";
import { getTemplate } from "@/lib/circuit/templates";
import { progressStore } from "@/lib/progress/store";
import { Palette } from "./Palette";
import { TemplateInfo, type LessonLink } from "./TemplateInfo";
import { TimerInternalsPanel } from "./TimerInternals";
import { appendScopeSamples, OscilloscopePanel, type ScopeSample } from "./Oscilloscope";
import { FresnelPanel } from "./Fresnel";
import { PropertiesPanel, type Selection } from "./PropertiesPanel";
import { ComponentSymbol } from "./symbols";
import { ContextMenu, type MenuItem } from "./ContextMenu";

type Tool = "select" | "wire";

// عناصر لها حالة تتغير مع الزمن، فتجري دارتها مع الزمن بدل حل واحد.
// (راسم الاهتزاز يعرض الإشارة مع الزمن، فيجري الزمن معه حتى في دارة ثابتة.)
const isDynamic = (kind: ComponentKind) =>
  kind === "capacitor" || kind === "inductor" || kind === "timer555" || kind === "ac_source" || kind === "three_phase_source" || kind === "oscilloscope";

// أعلى تواتر لمولد متناوب في الدارة (0 إن لم يوجد).
const acFrequency = (c: Circuit) =>
  Math.max(0, ...c.components.filter((x) => x.kind === "ac_source" || x.kind === "three_phase_source").map((x) => x.props.frequency as number));
// أطول خطوة زمنية: 1 ms، و 200 خطوة على الأقل في كل دور للمولد المتناوب. مع مكثفة أو وشيعة في المتناوب:
// 1000 خطوة، لأن طريقة أويلر العكسية تضيف ضياعًا وهميًا يزيح الطور (cos φ يخطئ بـ 0.8 % عند T/200،
// و 0.15 % عند T/1000). شبه المنحرف أدق لكنه يتذبذب بلا خمود في مكثفة موصولة مباشرة بخط.
const maxStep = (c: Circuit) => {
  const f = acFrequency(c);
  if (f <= 0) return 1e-3;
  const reactive = c.components.some((x) => x.kind === "capacitor" || x.kind === "inductor");
  return Math.min(1e-3, 1 / ((reactive ? 1000 : 200) * f));
};
// نافذة الراسم والمنحنيات: دوران (أو أربعة) للمولد المتناوب، وإلا 10 s.
const timeWindowOf = (c: Circuit, periods: number) => (acFrequency(c) > 0 ? periods / acFrequency(c) : 10);

// عينة لراسم الاهتزاز من نتيجة خطوة.
const scopeSample = (c: Circuit, t: number, components: Record<string, ComponentResult>): ScopeSample => ({
  t,
  channels: Object.fromEntries(
    c.components
      .filter((x) => x.kind === "oscilloscope" && components[x.id]?.scope)
      .map((x) => [x.id, [components[x.id].scope!.y1, components[x.id].scope!.y2]]),
  ),
});
type View = { x: number; y: number; zoom: number };

type Drag =
  | { kind: "move"; id: string; startWorld: Point; origin: Point; to: Point }
  | { kind: "pan"; startClient: Point; startView: View }
  | { kind: "wire"; from: Point; to: Point }
  | { kind: "hold"; id: string }
  | null;

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 3;
const WORLD = 40000; // حجم خلفية الشبكة بالبكسل

const toGrid = (world: Point): Point => ({ x: Math.round(world.x / GRID), y: Math.round(world.y / GRID) });

const TEMPLATE_KEY = "kahraba.lab.template";

// القالب يُفتح نسخةً: الطالب يعدّل نسخته فقط، والقالب الأصلي لا يتغير.
const copyOf = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

// عنصر منسوخ (Ctrl+C أو «نسخ» في قائمة الزر الأيمن). at = موضع آخر لصق، ليُزاح اللصق التالي عنه.
type Clip = { kind: ComponentKind; rotation: Rotation; props: Record<string, PropValue>; at: Point };
// قائمة الزر الأيمن: على عنصر، على سلك، أو على مساحة فارغة (at = نقطة الشبكة تحت المؤشر).
type Menu = { x: number; y: number; target: "component" | "wire" | "canvas"; at: Point };
const PASTE_OFFSET = 2; // خانات الشبكة بين العنصر المنسوخ ونسخته عند اللصق بلوحة المفاتيح

export function CircuitEditor({ lessons }: { lessons: Record<string, LessonLink> }) {
  const [history, dispatch] = useReducer(editorReducer, undefined, () => initHistory());
  const circuit = history.present;

  const [tool, setTool] = useState<Tool>("select");
  const [placing, setPlacing] = useState<ComponentKind | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  const [drag, setDrag] = useState<Drag>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [running, setRunning] = useState(false);
  // أزرار ضاغطة مضغوطة حاليًا (أثناء التشغيل). حالة مؤقتة لا تُحفظ في السجل.
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  // الزمن المحاكى لحظة الضغط على كل زر، والأزرار التي تنتظر خطوة زمنية قبل تحريرها (انظر release).
  const pressedAt = useRef(new Map<string, number>());
  const pendingRelease = useRef(new Set<string>());
  const [flowMode, setFlowMode] = useState<FlowMode>("both");
  // مقياس السرعة (px/s لكل أمبير). يُثبَّت عند أول تيار بعد «تشغيل»، ثم لا يتغير
  // حتى تبقى السرعة متناسبة مع الشدة عندما يغيّر الطالب القيم.
  const [scale, setScale] = useState<number | null>(null);
  const [boost, setBoost] = useState(1);
  const svgRef = useRef<SVGSVGElement>(null);
  // القالب المفتوح حاليًا (لعرض شرحه).
  const [activeTemplate, setActiveTemplate] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<Clip | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // تحميل الدارة المحفوظة في المتصفح، ثم الحفظ بعد كل تعديل.
  // رابط مثل /lab?template=rs-latch (من صفحة درس) يفتح القالب فوق الدارة المحفوظة، ويمكن التراجع عنه.
  useEffect(() => {
    let template: string | null = null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const parsed = saved ? parseCircuit(saved) : null;
      if (parsed) dispatch({ type: "load", circuit: parsed });
      template = localStorage.getItem(TEMPLATE_KEY);
    } catch {
      // التخزين غير متاح (نافذة خاصة مثلًا): نبدأ بلوحة فارغة.
    }
    const requested = new URLSearchParams(window.location.search).get("template");
    const fromLink = requested ? getTemplate(requested) : undefined;
    if (fromLink) {
      dispatch({ type: "replace", circuit: copyOf(fromLink.circuit) });
      template = fromLink.slug;
      progressStore.record({ kind: "template", id: fromLink.slug });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage والرابط متاحان في المتصفح فقط
    setActiveTemplate(template && getTemplate(template) ? template : null);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (activeTemplate) localStorage.setItem(TEMPLATE_KEY, activeTemplate);
      else localStorage.removeItem(TEMPLATE_KEY);
    } catch {
      // نتجاهل.
    }
    // نزيل ?template= من الرابط بعد فتح القالب، حتى لا يُعاد فتحه فوق تعديلات الطالب عند إعادة التحميل.
    // (لا نزيله أثناء التحميل نفسه: في وضع التطوير يشغّل React التحميل مرتين.)
    if (window.location.search.includes("template=")) window.history.replaceState(null, "", window.location.pathname);
  }, [activeTemplate, loaded]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, serializeCircuit(circuit));
    } catch {
      // نتجاهل: الحفظ ميزة إضافية.
    }
  }, [circuit, loaded]);

  const nets = useMemo(() => computeNets(circuit), [circuit]);

  // الدارة كما تُعرض وتُحاكى: الأزرار الممسوكة تُعتبر مضغوطة.
  const live = useMemo(
    () =>
      held.size === 0
        ? circuit
        : {
            ...circuit,
            components: circuit.components.map((c) => (held.has(c.id) ? { ...c, props: { ...c.props, pressed: true } } : c)),
          },
    [circuit, held],
  );
  // محاكاة المنطق: الحالة (ذاكرة القلابات ومخارج البوابات) والزمن يُمرَّران من حساب إلى الذي يليه.
  const [logicState, setLogicState] = useState<LogicState>(EMPTY_LOGIC_STATE);
  const [simTime, setSimTime] = useState(0);
  const [paused, setPaused] = useState(false);
  const [timeScale, setTimeScale] = useState(1);
  const [samples, setSamples] = useState<Sample[]>([]);
  // دارات المكثفة والوشيعة والمؤقت NE555: الزمن يجري أيضًا، والحالة (توتر المكثفات وتيار الوشائع
  // وقلاب المؤقت) تُمرَّر بين الخطوات.
  const [dcState, setDcState] = useState<DcState>(EMPTY_DC_STATE);
  const [analogSamples, setAnalogSamples] = useState<AnalogSample[]>([]);
  const [scopeSamples, setScopeSamples] = useState<ScopeSample[]>([]);
  const hasDynamic = useMemo(() => live.components.some((c) => isDynamic(c.kind)), [live]);
  const hasTimer = useMemo(() => live.components.some((c) => c.kind === "timer555"), [live]);
  const hasSwitching = useMemo(() => live.components.some((c) => SWITCHING[c.kind]), [live]);
  const acFreq = useMemo(() => acFrequency(live), [live]);
  const hasTransformer = useMemo(() => live.components.some((c) => c.kind === "transformer"), [live]);
  const scopes = useMemo(() => live.components.filter((c) => c.kind === "oscilloscope").map((c) => ({ id: c.id, label: c.label })), [live]);
  // أجهزة القياس التي تُرسم أشعتها في لوحة فرينل (في دارة فيها مولد متناوب).
  const meters = useMemo(
    () =>
      live.components
        .filter((c) => c.kind === "voltmeter" || c.kind === "ammeter")
        .map((c) => ({ id: c.id, label: c.label, unit: c.kind === "voltmeter" ? ("V" as const) : ("A" as const) })),
    [live],
  );
  // دارة تجمع عناصر منطقية وكهربائية: المحركان معًا عبر الجسر (mixed.ts)، والزمن يجري دائمًا.
  const mixedCircuit = useMemo(() => isMixedCircuit(live), [live]);
  const run = useMemo(
    // للعرض فقط: خطوة متناهية الصغر من الحالة الحالية، فلا يتقدم الزمن هنا (المؤقت هو من يتقدم).
    () =>
      running
        ? runCircuit(live, logicState, simTime, hasDynamic || mixedCircuit ? { state: dcState, dt: 1e-7 } : undefined)
        : null,
    [running, live, logicState, simTime, hasDynamic, mixedCircuit, dcState],
  );
  const result = run?.result ?? null;
  const mixed = run?.engine === "mixed" && run.result.ok ? run.result : null;
  // في الدارة المختلطة: الجزء الكهربائي (حركة الإلكترونات، المؤقت) والجزء المنطقي (ألوان الأسلاك، المخطط الزمني).
  const dc = run?.engine === "dc" && run.result.ok ? run.result : (mixed?.dc ?? null);
  const logic = run?.engine === "logic" && run.result.ok ? run.result : (mixed?.logic ?? null);
  const isLogic = run?.engine === "logic";
  const isMixed = run?.engine === "mixed";
  // دارة كهربائية تجري مع الزمن (مكثفة، وشيعة، NE555، أو جزء كهربائي في دارة مختلطة).
  const isTransient = (run?.engine === "dc" && hasDynamic) || isMixed;
  const showsLogic = isLogic || isMixed;
  const analog = useMemo(() => analogSignals(live), [live]);
  const showsAnalog = (run?.engine === "dc" && hasDynamic) || (isMixed && analog.length > 0);
  const analogWindow = useMemo(() => timeWindowOf(live, 4), [live]);

  // في الدارة المختلطة تتلون حسب القيمة المنطقية فقط الأسلاك التي تمس عنصرًا منطقيًا.
  const logicWires = useMemo(() => {
    if (!mixedCircuit) return null;
    const nets = computeNets(live);
    const logicNets = new Set(
      live.components.filter((c) => getDef(c.kind).simulation === "logic").flatMap((c) => terminalPoints(c).map(nets.netOf)),
    );
    return new Set(live.wires.filter((w) => logicNets.has(nets.netOf(w.a))).map((w) => w.id));
  }, [mixedCircuit, live]);

  // تسجيل التوترات والشدات للمنحنيات.
  useEffect(() => {
    if (!dc || !showsAnalog) return;
    const values = Object.fromEntries(
      analog.map((s) => [s.id, s.unit === "V" ? (dc.components[s.id]?.voltage ?? 0) : (dc.components[s.id]?.current ?? 0)]),
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- عينة جديدة بعد كل خطوة زمنية
    setAnalogSamples((h) => appendAnalogSample(h, { t: simTime, values }, analogWindow));
  }, [dc, showsAnalog, analog, simTime, analogWindow]);

  useEffect(() => {
    if (!logic) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- حفظ حالة الذاكرة بعد كل حساب منطقي
    if (JSON.stringify(logic.state) !== JSON.stringify(logicState)) setLogicState(logic.state);
  }, [logic, logicState]);

  const signals = useMemo(() => timelineSignals(live), [live]);
  const freqs = useMemo(() => clockFrequencies(live), [live]);
  const timeWindow = freqs.length ? 8 / Math.min(...freqs) : 10;

  // تسجيل الإشارات للمخطط الزمني.
  useEffect(() => {
    if (!logic) return;
    const values = Object.fromEntries(signals.map((s) => [s.id, logic.components[s.id]?.logic ?? ("X" as LogicValue)]));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- عينة جديدة بعد كل حساب
    setSamples((h) => appendSample(h, { t: simTime, values }, timeWindow));
  }, [logic, signals, simTime, timeWindow]);

  // مرور الزمن: نتقدم بخطوات صغيرة (ربع دورة لأسرع ساعة) حتى لا تفوتنا أي جبهة.
  const latest = useRef({ live, logicState, simTime, dcState });
  useEffect(() => {
    latest.current = { live, logicState, simTime, dcState };
  });
  const advanceTo = useCallback((target: number) => {
    const { live: c, logicState: start, simTime: from, dcState: dcStart } = latest.current;
    const hasScope = c.components.some((x) => x.kind === "oscilloscope");
    const scope: ScopeSample[] = [];
    if (isMixedCircuit(c)) {
      // خطوات من 1 ms على الأكثر، وأقصر من ربع دورة أسرع ساعة منطقية حتى لا تفوتنا جبهة.
      const f = clockFrequencies(c);
      const maxDt = Math.min(maxStep(c), f.length ? 1 / (4 * Math.max(...f)) : 1e-3);
      const n = Math.min(400, Math.max(1, Math.ceil((target - from) / maxDt)));
      const dt = (target - from) / n;
      let state: MixedState = { dc: dcStart, logic: start };
      for (let i = 1; i <= n; i++) {
        const r = simulateMixed(c, state, from + i * dt, dt);
        if (!r.ok) break;
        state = r.state;
        if (hasScope) scope.push(scopeSample(c, from + i * dt, r.components));
      }
      latest.current = { ...latest.current, dcState: state.dc, logicState: state.logic, simTime: target };
      setDcState(state.dc);
      setLogicState(state.logic);
      setSimTime(target);
      if (hasScope) setScopeSamples((h) => appendScopeSamples(h, scope, timeWindowOf(c, 2)));
      return;
    }
    if (c.components.some((x) => isDynamic(x.kind))) {
      // خطوات من 1 ms على الأكثر (أويلر العكسية)، و T/200 للمولد المتناوب، حتى 400 خطوة لكل نبضة مؤقت.
      // stepTransient يحدد داخل الخطوة لحظة انقلاب قلاب NE555 بدقة.
      const n = Math.min(400, Math.max(1, Math.ceil((target - from) / maxStep(c))));
      const dt = (target - from) / n;
      let state = dcStart;
      for (let i = 1; i <= n; i++) {
        // الراسم يسجل كل خطوة جزئية (حول لحظة القدح أو الإطفاء) حتى تظهر القفزات بدقة.
        const r = stepTransient(c, state, dt, undefined, 32, hasScope ? (sub) => scope.push(scopeSample(c, sub.state.time ?? from + i * dt, sub.components)) : undefined);
        if (!r.ok) break;
        state = r.state;
      }
      latest.current = { ...latest.current, dcState: state, simTime: target };
      setDcState(state);
      setSimTime(target);
      if (hasScope) setScopeSamples((h) => appendScopeSamples(h, scope, timeWindowOf(c, 2)));
      return;
    }
    const f = clockFrequencies(c);
    const step = f.length ? 1 / (4 * Math.max(...f)) : target - from;
    let t = from;
    let state = start;
    for (let i = 0; i < 400 && t < target - 1e-12; i++) {
      t = Math.min(target, t + step);
      const r = simulateLogic(c, state, t);
      if (!r.ok) break;
      state = r.state;
    }
    latest.current = { ...latest.current, logicState: state, simTime: t };
    setLogicState(state);
    setSimTime(t);
  }, []);

  useEffect(() => {
    if (!running || !(isLogic || isTransient) || paused) return;
    const TICK = 0.05;
    const id = window.setInterval(() => advanceTo(latest.current.simTime + TICK * timeScale), TICK * 1000);
    return () => window.clearInterval(id);
  }, [running, isLogic, isTransient, paused, timeScale, advanceTo]);

  const flagged = useMemo(() => {
    if (!result) return new Set<string>();
    const issues = result.ok ? result.warnings : [...result.errors, ...result.warnings];
    return new Set(issues.flatMap((i) => i.componentIds));
  }, [result]);
  const resultOf = (id: string): ComponentResult | undefined => (result?.ok ? result.components[id] : undefined);
  const largest = dc ? maxCurrent(live, dc) : 0;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- تثبيت المقياس مرة واحدة عند ظهور أول تيار
    if (running && scale === null && largest > 0) setScale(TARGET_SPEED / largest);
  }, [running, scale, largest]);
  const selectedComponent =
    selection?.type === "component" ? (circuit.components.find((c) => c.id === selection.id) ?? null) : null;
  const selectedWire = selection?.type === "wire" && circuit.wires.some((w) => w.id === selection.id);

  const toWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = svgRef.current!.getBoundingClientRect();
      return { x: (clientX - rect.left - view.x) / view.zoom, y: (clientY - rect.top - view.y) / view.zoom };
    },
    [view],
  );

  const deleteSelection = useCallback(() => {
    if (!selection) return;
    dispatch({ type: "remove", ids: [selection.id] });
    setSelection(null);
  }, [selection]);

  const rotateSelection = useCallback(() => {
    if (selection?.type === "component") dispatch({ type: "rotate", id: selection.id });
  }, [selection]);

  const cancel = useCallback(() => {
    setPlacing(null);
    setDrag(null);
    setSelection(null);
  }, []);

  // ---------- نسخ / لصق / حفظ في ملف ----------

  const copySelection = (): boolean => {
    if (!selectedComponent) return false;
    const { kind, rotation, props, x, y } = selectedComponent;
    setClipboard({ kind, rotation, props: { ...props }, at: { x, y } });
    return true;
  };

  const cutSelection = (): boolean => {
    if (!copySelection()) return false;
    deleteSelection();
    return true;
  };

  // يلصق العنصر المنسوخ عند النقطة المعطاة، أو بجانب آخر نسخة (مزاحًا قليلًا) إن لم تُعطَ.
  const paste = (at?: Point, clip: Clip | null = clipboard): boolean => {
    if (!clip) return false;
    const target = at ?? { x: clip.at.x + PASTE_OFFSET, y: clip.at.y + PASTE_OFFSET };
    const snapped = snapOntoWire(circuit, clip.kind, target, clip.rotation);
    dispatch({ type: "add", kind: clip.kind, at: snapped.at, rotation: snapped.rotation, props: { ...clip.props } });
    setSelection({ type: "component", id: `c${circuit.nextId}` });
    setClipboard({ ...clip, at: snapped.at });
    setPlacing(null);
    return true;
  };

  // تكرار = نسخ ولصق مباشرة بجانب العنصر، دون تغيير ما في الحافظة.
  const duplicateSelection = (): boolean => {
    if (!selectedComponent) return false;
    const { kind, rotation, props, x, y } = selectedComponent;
    return paste(undefined, { kind, rotation, props: { ...props }, at: { x, y } });
  };

  // الدارة محفوظة تلقائيًا في هذا المتصفح؛ «حفظ في ملف» يصدّرها لنقلها إلى جهاز آخر أو مشاركتها.
  const saveToFile = (): boolean => {
    const blob = new Blob([serializeCircuit(circuit)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeTemplate ?? "dara"}.kahraba.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  };

  const openFile = (): boolean => {
    fileInput.current?.click();
    return true;
  };

  const loadFromFile = async (file: File) => {
    const parsed = parseCircuit(await file.text());
    if (!parsed) {
      window.alert("تعذّر فتح الملف: ليس دارة محفوظة من مختبر كهرباء باك، أو أنه تالف.");
      return;
    }
    const empty = circuit.components.length + circuit.wires.length === 0;
    if (!empty && !window.confirm(`فتح «${file.name}» مكان الدارة الحالية؟ يمكنك الرجوع إلى دارتك بـ Ctrl+Z.`)) return;
    dispatch({ type: "replace", circuit: parsed });
    setActiveTemplate(null);
    setSelection(null);
    setPlacing(null);
    setRunning(false);
    resetSimulation();
    setView({ x: 0, y: 0, zoom: 1 });
  };

  // الاختصارات تقرأ آخر نسخة من الدوال (الحافظة والتحديد يتغيران مع كل رسم).
  const clipboardKeys = useRef<Record<string, () => boolean>>({});
  useEffect(() => {
    clipboardKeys.current = {
      c: copySelection,
      x: cutSelection,
      v: () => paste(cursor ?? undefined),
      d: duplicateSelection,
      s: saveToFile,
      o: openFile,
    };
  });

  const openMenu = (e: ReactMouseEvent, target: Menu["target"]) => {
    e.preventDefault();
    e.stopPropagation();
    if (drag) return;
    setPlacing(null);
    setMenu({ x: e.clientX, y: e.clientY, target, at: toGrid(toWorld(e.clientX, e.clientY)) });
  };

  // اختصارات لوحة المفاتيح (تُتجاهل أثناء الكتابة في حقل).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "redo" : "undo" });
      } else if ((e.ctrlKey || e.metaKey) && key === "y") {
        e.preventDefault();
        dispatch({ type: "redo" });
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && key in clipboardKeys.current) {
        // Ctrl+C / X / D تعمل على العنصر المحدد فقط، و Ctrl+V عند وجود عنصر منسوخ؛ وإلا يبقى سلوك المتصفح.
        if (clipboardKeys.current[key]()) e.preventDefault();
      } else if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      } else if (key === "delete" || key === "backspace") {
        deleteSelection();
      } else if (key === "r") {
        rotateSelection();
      } else if (key === "w") {
        setTool((t) => (t === "wire" ? "select" : "wire"));
      } else if (key === "escape") {
        cancel();
        setMenu(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteSelection, rotateSelection, cancel]);

  // التكبير بعجلة الفأرة حول موضع المؤشر.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      setView((v) => {
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * Math.exp(-e.deltaY * 0.0015)));
        const k = zoom / v.zoom;
        return { zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBy = (factor: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = rect.width / 2;
    const py = rect.height / 2;
    setView((v) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor));
      const k = zoom / v.zoom;
      return { zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  };

  // ---------- أحداث المؤشر ----------

  const capture = (e: ReactPointerEvent) => {
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // بعض الأجهزة ترفض الالتقاط؛ السحب يعمل دونه ما دام المؤشر فوق اللوحة.
    }
  };

  const onBackgroundDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const at = toGrid(toWorld(e.clientX, e.clientY));
    if (placing) {
      dispatch({ type: "add", kind: placing, ...snapOntoWire(circuit, placing, at) });
      setSelection({ type: "component", id: `c${circuit.nextId}` });
      setPlacing(null);
      return;
    }
    capture(e);
    if (tool === "wire") {
      setDrag({ kind: "wire", from: at, to: at });
    } else {
      setSelection(null);
      setDrag({ kind: "pan", startClient: { x: e.clientX, y: e.clientY }, startView: view });
    }
  };

  const onComponentDown = (e: ReactPointerEvent, comp: CircuitComponent) => {
    if (e.button !== 0 || placing) return;
    e.stopPropagation();
    capture(e);
    setSelection({ type: "component", id: comp.id });
    // أثناء التشغيل: النقر على القاطعة يغير حالتها، والضغط المستمر على الزر الضاغط يغلقه.
    if (running && comp.kind === "logic_input") {
      dispatch({ type: "setProp", id: comp.id, key: "high", value: comp.props.high !== true });
      return;
    }
    if (running && comp.kind === "switch") {
      dispatch({ type: "setProp", id: comp.id, key: "closed", value: comp.props.closed !== true });
      return;
    }
    if (running && comp.kind === "push_button") {
      pressedAt.current.set(comp.id, simTime);
      setHeld((h) => new Set(h).add(comp.id));
      setDrag({ kind: "hold", id: comp.id });
      return;
    }
    // اختيار عنصر في وضع السلك يعيد إلى وضع التحديد والتحريك (الأسلاك تُرسم من الأطراف في الوضعين).
    setTool("select");
    setDrag({ kind: "move", id: comp.id, startWorld: toWorld(e.clientX, e.clientY), origin: { x: comp.x, y: comp.y }, to: { x: comp.x, y: comp.y } });
  };

  const onTerminalDown = (e: ReactPointerEvent, p: Point) => {
    if (e.button !== 0 || placing) return;
    e.stopPropagation();
    capture(e);
    setDrag({ kind: "wire", from: p, to: p });
  };

  const onWireDown = (e: ReactPointerEvent, id: string) => {
    if (e.button !== 0 || placing) return;
    e.stopPropagation();
    if (tool === "wire") {
      capture(e);
      const at = toGrid(toWorld(e.clientX, e.clientY));
      setDrag({ kind: "wire", from: at, to: at });
    } else {
      setSelection({ type: "wire", id });
    }
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const world = toWorld(e.clientX, e.clientY);
    setCursor(toGrid(world));
    if (!drag) return;
    if (drag.kind === "pan") {
      setView({
        ...drag.startView,
        x: drag.startView.x + e.clientX - drag.startClient.x,
        y: drag.startView.y + e.clientY - drag.startClient.y,
      });
    } else if (drag.kind === "move") {
      setDrag({
        ...drag,
        to: {
          x: drag.origin.x + Math.round((world.x - drag.startWorld.x) / GRID),
          y: drag.origin.y + Math.round((world.y - drag.startWorld.y) / GRID),
        },
      });
    } else if (drag.kind === "wire") {
      setDrag({ ...drag, to: toGrid(world) });
    }
  };

  const onPointerUp = () => {
    if (drag?.kind === "move" && (drag.to.x !== drag.origin.x || drag.to.y !== drag.origin.y)) {
      const target = moveTarget(drag.id, drag.to);
      if (target) dispatch({ type: "move", id: drag.id, to: target.at, rotation: target.rotation });
    } else if (drag?.kind === "wire") {
      dispatch({ type: "wire", from: drag.from, to: drag.to });
    } else if (drag?.kind === "hold") {
      release(drag.id);
    }
    setDrag(null);
  };

  // عنصر غير موصول يُدرج في السلك الذي يُسقط فوقه (انظر snapOntoWire). العنصر الموصول تتبعه أسلاكه فلا يُعدَّل موضعه.
  const moveTarget = (id: string, to: Point) => {
    const comp = circuit.components.find((c) => c.id === id);
    if (!comp) return null;
    const ends = terminalPoints(comp);
    const attached = circuit.wires.some((w) => ends.some((t) => samePoint(t, w.a) || samePoint(t, w.b)));
    return attached ? { at: to, rotation: comp.rotation } : snapOntoWire(circuit, comp.kind, to, comp.rotation);
  };

  const unhold = (ids: Iterable<string>) =>
    setHeld((h) => {
      const next = new Set(h);
      for (const id of ids) next.delete(id);
      return next;
    });
  // نقرة سريعة على الزر الضاغط قد تبدأ وتنتهي بين خطوتين زمنيتين (كل 50 ms)، فلا يراها المحرك
  // (مثلًا لا تنطلق المؤجلة NE555). لذلك إذا كان الزمن يجري ولم يتقدم منذ الضغط، يبقى الزر مضغوطًا
  // حتى الخطوة التالية.
  const release = (id: string) => {
    const timeFlows = (isLogic || isTransient) && !paused;
    if (timeFlows && pressedAt.current.get(id) === latest.current.simTime) pendingRelease.current.add(id);
    else unhold([id]);
  };
  useEffect(() => {
    if (pendingRelease.current.size === 0) return;
    const ids = [...pendingRelease.current];
    pendingRelease.current.clear();
    unhold(ids);
  }, [simTime, paused]);

  const newCircuit = () => {
    if (circuit.components.length + circuit.wires.length === 0) return;
    if (!window.confirm("مسح اللوحة والبدء بدارة جديدة؟ يمكنك التراجع بـ Ctrl+Z.")) return;
    dispatch({ type: "remove", ids: [...circuit.components.map((c) => c.id), ...circuit.wires.map((w) => w.id)] });
    setSelection(null);
    setActiveTemplate(null);
  };

  // كل ما يخص التشغيل الجاري يُصفَّر عند التشغيل/الإيقاف أو فتح دارة أخرى.
  const resetSimulation = () => {
    setHeld(new Set());
    pendingRelease.current.clear();
    setScale(null);
    setBoost(1);
    setLogicState(EMPTY_LOGIC_STATE);
    setSimTime(0);
    setSamples([]);
    setDcState(EMPTY_DC_STATE);
    setAnalogSamples([]);
    setScopeSamples([]);
    setPaused(false);
  };

  const openTemplate = (slug: string) => {
    const template = getTemplate(slug);
    if (!template) return;
    const empty = circuit.components.length + circuit.wires.length === 0;
    if (!empty && !window.confirm(`فتح «${template.title}» مكان الدارة الحالية؟ يمكنك الرجوع إلى دارتك بـ Ctrl+Z.`)) return;
    dispatch({ type: "replace", circuit: copyOf(template.circuit) });
    setActiveTemplate(slug);
    progressStore.record({ kind: "template", id: slug });
    setSelection(null);
    setPlacing(null);
    setRunning(false);
    resetSimulation();
    setView({ x: 0, y: 0, zoom: 1 });
  };
  const template = activeTemplate ? getTemplate(activeTemplate) : undefined;

  // ---------- العرض ----------

  const menuItems = (m: Menu): MenuItem[] => {
    const sep: MenuItem = { kind: "separator" };
    if (m.target === "component") {
      return [
        { kind: "item", label: "نسخ", shortcut: "Ctrl+C", onSelect: copySelection },
        { kind: "item", label: "قص", shortcut: "Ctrl+X", onSelect: cutSelection },
        { kind: "item", label: "تكرار", shortcut: "Ctrl+D", onSelect: duplicateSelection },
        sep,
        { kind: "item", label: "تدوير", shortcut: "R", onSelect: rotateSelection },
        sep,
        { kind: "item", label: "حذف", shortcut: "Delete", onSelect: deleteSelection, danger: true },
      ];
    }
    if (m.target === "wire") {
      return [{ kind: "item", label: "حذف السلك", shortcut: "Delete", onSelect: deleteSelection, danger: true }];
    }
    const empty = circuit.components.length + circuit.wires.length === 0;
    return [
      {
        kind: "item",
        label: clipboard ? `لصق «${getDef(clipboard.kind).label}» هنا` : "لصق هنا",
        shortcut: "Ctrl+V",
        onSelect: () => paste(m.at),
        disabled: !clipboard,
      },
      sep,
      { kind: "item", label: "تراجع", shortcut: "Ctrl+Z", onSelect: () => dispatch({ type: "undo" }), disabled: history.past.length === 0 },
      { kind: "item", label: "إعادة", shortcut: "Ctrl+Y", onSelect: () => dispatch({ type: "redo" }), disabled: history.future.length === 0 },
      sep,
      { kind: "item", label: "حفظ الدارة في ملف", shortcut: "Ctrl+S", onSelect: saveToFile, disabled: empty },
      { kind: "item", label: "فتح دارة من ملف…", shortcut: "Ctrl+O", onSelect: openFile },
      sep,
      { kind: "item", label: "إعادة ضبط العرض", onSelect: () => setView({ x: 0, y: 0, zoom: 1 }) },
      { kind: "item", label: "دارة جديدة", onSelect: newCircuit, disabled: empty, danger: true },
    ];
  };

  const wirePreview = drag?.kind === "wire" ? routeWire(circuit, drag.from, drag.to) : [];
  const ghost = placing && cursor ? snapOntoWire(circuit, placing, cursor) : null;
  const svgCursor = placing ? "copy" : drag?.kind === "pan" ? "grabbing" : tool === "wire" ? "crosshair" : "default";

  return (
    <div
      className="grid min-h-[calc(100dvh-4rem)] grid-cols-1 lg:grid-cols-[15rem_1fr_16rem]"
      style={{ ["--lab-body" as string]: "#ffffff" }}
    >
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void loadFromFile(file);
        }}
      />
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu)} onClose={() => setMenu(null)} />}

      <aside className="order-3 max-h-[60vh] overflow-y-auto border-line bg-white p-3 lg:order-none lg:max-h-[calc(100dvh-4rem)] lg:border-e">
        <Palette
          placing={placing}
          onPick={(kind) => {
            setPlacing(kind);
            setSelection(null);
            setTool("select");
          }}
          activeTemplate={activeTemplate}
          onOpenTemplate={openTemplate}
        />
      </aside>

      <section className="order-1 flex min-w-0 flex-col lg:order-none">
        <Toolbar
          tool={tool}
          setTool={setTool}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          dispatch={dispatch}
          zoom={view.zoom}
          zoomBy={zoomBy}
          resetView={() => setView({ x: 0, y: 0, zoom: 1 })}
          hasSelection={selection !== null}
          canRotate={selection?.type === "component"}
          onRotate={rotateSelection}
          onDelete={deleteSelection}
          onNew={newCircuit}
          running={running}
          onToggleRun={() => {
            // التيار المتناوب بالحركة البطيئة افتراضيًا: دور واحد في الثانية (50 Hz ⇒ ×0.02).
            if (!running && acFrequency(live) > 0) setTimeScale(Math.min(1, 1 / acFrequency(live)));
            setRunning((r) => !r);
            resetSimulation();
          }}
        />

        <div dir="ltr" className="relative h-[60vh] min-h-80 flex-1 lg:h-auto">
          {placing && (
            <p dir="rtl" className="pointer-events-none absolute inset-x-0 top-3 z-10 mx-auto w-fit rounded-md bg-electric-soft px-3 py-1.5 text-sm text-navy shadow-sm">
              انقر على اللوحة لوضع «{getDef(placing).label}». اضغط Esc للإلغاء.
            </p>
          )}

          <svg
            ref={svgRef}
            role="application"
            aria-label="لوحة رسم الدارة"
            className="absolute inset-0 h-full w-full select-none"
            style={{ touchAction: "none", cursor: svgCursor, background: "#f6f8fb" }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              if (drag?.kind === "hold") release(drag.id);
              setDrag(null);
            }}
            onPointerLeave={() => setCursor(null)}
            onContextMenu={(e) => {
              setSelection(null);
              openMenu(e, "canvas");
            }}
          >
            <defs>
              <pattern id="lab-grid" width={GRID} height={GRID} patternUnits="userSpaceOnUse" x={-GRID / 2} y={-GRID / 2}>
                <circle cx={GRID / 2} cy={GRID / 2} r={1} fill="#c9d3e0" />
              </pattern>
            </defs>

            <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
              <rect
                x={-WORLD / 2}
                y={-WORLD / 2}
                width={WORLD}
                height={WORLD}
                fill="url(#lab-grid)"
                onPointerDown={onBackgroundDown}
              />

              {/* الأسلاك */}
              {circuit.wires.map((w) => {
                const selected = selection?.type === "wire" && selection.id === w.id;
                return (
                  <g
                    key={w.id}
                    onPointerDown={(e) => onWireDown(e, w.id)}
                    onContextMenu={(e) => {
                      setSelection({ type: "wire", id: w.id });
                      openMenu(e, "wire");
                    }}
                    className="cursor-pointer"
                  >
                    <line x1={w.a.x * GRID} y1={w.a.y * GRID} x2={w.b.x * GRID} y2={w.b.y * GRID} stroke="transparent" strokeWidth={12} />
                    <line
                      x1={w.a.x * GRID}
                      y1={w.a.y * GRID}
                      x2={w.b.x * GRID}
                      y2={w.b.y * GRID}
                      {...wireStyle(selected, logicWires && !logicWires.has(w.id) ? undefined : logic?.valueAt(w.a))}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}

              {nets.junctions.map((p) => (
                <circle key={`${p.x},${p.y}`} cx={p.x * GRID} cy={p.y * GRID} r={3.5} fill="#3b4a5f" pointerEvents="none" />
              ))}

              {/* العناصر */}
              {live.components.map((comp) => {
                const moving = drag?.kind === "move" && drag.id === comp.id;
                const target = moving ? moveTarget(comp.id, drag.to) : null;
                const shown = target ? { ...comp, x: target.at.x, y: target.at.y, rotation: target.rotation } : comp;
                return (
                  <PlacedComponent
                    key={comp.id}
                    comp={shown}
                    selected={selection?.type === "component" && selection.id === comp.id}
                    dimmed={moving}
                    flagged={flagged.has(comp.id)}
                    result={resultOf(comp.id)}
                    onDown={(e) => onComponentDown(e, comp)}
                    onContextMenu={(e) => {
                      setSelection({ type: "component", id: comp.id });
                      openMenu(e, "component");
                    }}
                    onTerminalDown={onTerminalDown}
                  />
                );
              })}

              {dc && scale !== null && <FlowLayer circuit={live} result={dc} mode={flowMode} scale={scale * boost} />}

              {/* معاينة السلك أثناء الرسم */}
              {wirePreview.map(([a, b], i) => (
                <line
                  key={i}
                  x1={a.x * GRID}
                  y1={a.y * GRID}
                  x2={b.x * GRID}
                  y2={b.y * GRID}
                  stroke="#0891b2"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  pointerEvents="none"
                />
              ))}

              {/* معاينة العنصر قبل وضعه */}
              {placing && ghost && (
                <g transform={`translate(${ghost.at.x * GRID} ${ghost.at.y * GRID}) rotate(${ghost.rotation * 90})`} opacity={0.45} pointerEvents="none" fill="none" stroke="#0891b2" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" color="#0891b2">
                  <ComponentSymbol kind={placing} />
                </g>
              )}

              {/* نقطة الشبكة تحت المؤشر في وضع السلك */}
              {tool === "wire" && cursor && !drag && (
                <circle cx={cursor.x * GRID} cy={cursor.y * GRID} r={4} fill="none" stroke="#0891b2" strokeWidth={1.5} pointerEvents="none" />
              )}
            </g>
          </svg>

          {run && (
            <StatusBar
              ok={run.result.ok}
              issues={run.result.ok ? run.result.warnings : [...run.result.errors, ...run.result.warnings]}
              note={[run.engine === "logic" ? LOGIC_NOTE : DC_NOTE, hasSwitching && SWITCHING_NOTE, hasTransformer && TRANSFORMER_NOTE, hasTimer && TIMER_NOTE, isMixed && MIXED_NOTE].filter(Boolean).join(" ")}
            />
          )}
          {(isLogic || isTransient) && (
            <LogicControls
              time={simTime}
              paused={paused}
              setPaused={setPaused}
              canStep={showsLogic && freqs.length > 0}
              showLegend={showsLogic}
              side={isTransient ? "left" : "right"}
              onStep={() => {
                setPaused(true);
                const edge = nextClockEdge(live, simTime);
                if (edge !== null) advanceTo(edge + 1e-9);
              }}
              timeScale={timeScale}
              setTimeScale={setTimeScale}
            />
          )}
          {dc && (
            <FlowControls
              mode={flowMode}
              setMode={setFlowMode}
              boost={boost}
              setBoost={setBoost}
              largest={largest}
              onRecalibrate={() => {
                setScale(largest > 0 ? TARGET_SPEED / largest : null);
                setBoost(1);
              }}
            />
          )}

          {circuit.components.length === 0 && circuit.wires.length === 0 && !placing && (
            <div dir="rtl" className="pointer-events-none absolute inset-x-0 top-6 mx-auto w-fit rounded-md bg-white/90 px-4 py-2 text-sm text-muted shadow-sm">
              اللوحة فارغة. اختر عنصرًا من القائمة لتبدأ.
            </div>
          )}
        </div>
        {showsLogic && <TimingDiagram signals={signals} history={samples} now={simTime} window={timeWindow} />}
        {showsAnalog && <AnalogChart signals={analog} history={analogSamples} now={simTime} window={analogWindow} />}
        {running && dc && scopes.length > 0 && (
          <OscilloscopePanel scopes={scopes} history={scopeSamples} now={simTime} window={timeWindowOf(live, 2)} period={acFreq > 0 ? 1 / acFreq : null} />
        )}
        {running && dc && acFreq > 0 && meters.length > 0 && (
          <FresnelPanel entries={meters.map((m) => ({ ...m, phasor: dc.components[m.id]?.phasor }))} />
        )}
      </section>

      <aside className="order-2 border-line bg-white p-3 lg:order-none lg:border-s">
        {template && <TemplateInfo template={template} lessons={lessons} onClose={() => setActiveTemplate(null)} />}
        {dc && hasTimer && (
          <TimerInternalsPanel
            timers={live.components
              .filter((c) => c.kind === "timer555" && dc.components[c.id]?.timer)
              .map((c) => ({ id: c.id, label: c.label, out: dc.components[c.id].voltage, internals: dc.components[c.id].timer! }))}
          />
        )}
        <PropertiesPanel
          selected={selectedComponent}
          result={selectedComponent ? resultOf(selectedComponent.id) : undefined}
          running={running}
          isWire={selectedWire}
          onChange={(key, value) => selectedComponent && dispatch({ type: "setProp", id: selectedComponent.id, key, value })}
          onRotate={rotateSelection}
          onDelete={deleteSelection}
        />
      </aside>
    </div>
  );
}

function PlacedComponent({
  comp,
  selected,
  dimmed,
  flagged,
  result,
  onDown,
  onContextMenu,
  onTerminalDown,
}: {
  comp: CircuitComponent;
  selected: boolean;
  dimmed: boolean;
  flagged: boolean;
  result?: ComponentResult;
  onDown: (e: ReactPointerEvent) => void;
  onContextMenu: (e: ReactMouseEvent) => void;
  onTerminalDown: (e: ReactPointerEvent, p: Point) => void;
}) {
  const def = getDef(comp.kind);
  const color = flagged ? "#d97706" : selected ? "#0891b2" : "#1e293b";
  // موضع القراءة: تحت العنصر الأفقي، وبجانب العنصر العمودي حتى لا تغطي ما تحته.
  const rotated = [
    { x: def.box.x, y: def.box.y },
    { x: def.box.x + def.box.w, y: def.box.y + def.box.h },
  ].map((p) => rotatePoint(p, comp.rotation));
  const vertical = comp.rotation % 2 === 1;
  const readingCenter = vertical
    ? { x: comp.x * GRID + Math.max(...rotated.map((p) => p.x)) + 40, y: comp.y * GRID }
    : { x: comp.x * GRID, y: comp.y * GRID + Math.max(...rotated.map((p) => p.y)) + 12 };

  // موضع الاسم: فوق مستطيل الإحاطة بعد الدوران.
  const corners = [
    { x: def.box.x, y: def.box.y },
    { x: def.box.x + def.box.w, y: def.box.y + def.box.h },
  ].map((p) => rotatePoint({ x: p.x, y: p.y }, comp.rotation));
  const top = Math.min(...corners.map((p) => p.y));
  const main = def.mainProp && def.props.find((p) => p.key === def.mainProp);
  const value = main && main.type === "number" ? formatSI(comp.props[main.key] as number, main.unit) : null;

  return (
    <g opacity={dimmed ? 0.6 : 1}>
      <g
        transform={`translate(${comp.x * GRID} ${comp.y * GRID}) rotate(${comp.rotation * 90})`}
        onPointerDown={onDown}
        onContextMenu={onContextMenu}
        className="cursor-move"
        color={color}
        stroke={color}
        fill="none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect
          x={def.box.x}
          y={def.box.y}
          width={def.box.w}
          height={def.box.h}
          fill={selected ? "rgba(8,145,178,0.07)" : "transparent"}
          stroke={selected ? "#0891b2" : "none"}
          strokeWidth={1}
          strokeDasharray="4 3"
          rx={4}
        />
        {comp.kind === "lamp" && result?.brightness !== undefined && result.brightness > 0.001 && (
          <circle r={22} fill="#facc15" stroke="none" opacity={Math.min(1, 0.15 + 0.75 * Math.sqrt(result.brightness))} />
        )}
        {comp.kind === "led" && result?.brightness !== undefined && result.brightness > 0.001 && (
          <circle r={18} fill="#ef4444" stroke="none" opacity={Math.min(0.9, 0.2 + 0.7 * Math.sqrt(result.brightness))} />
        )}
        {/* تماس المرحل يُرسم مغلقًا عندما تجذبه الوشيعة (حالة محسوبة، لا خاصية يغيرها الطالب). */}
        <ComponentSymbol kind={comp.kind} props={comp.kind === "relay" ? { ...comp.props, energized: result?.relay?.closed === true } : comp.props} />
        {comp.kind === "logic_probe" && result?.logic === 1 && (
          <circle r={11} fill="#22c55e" stroke="none" opacity={0.75} pointerEvents="none" />
        )}
      </g>

      {result?.reading && (
        <g pointerEvents="none">
          <rect
            x={readingCenter.x - 34}
            y={readingCenter.y - 9}
            width={68}
            height={18}
            rx={4}
            fill="#0b1d3a"
          />
          <text
            x={readingCenter.x}
            y={readingCenter.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={11}
            fontWeight={600}
            fill="#cff4fc"
            fontFamily="ui-monospace, monospace"
          >
            {result.reading.text}
          </text>
        </g>
      )}

      <text
        x={comp.x * GRID}
        y={comp.y * GRID + top - 6}
        textAnchor="middle"
        fontSize={11}
        fill="#55657d"
        fontFamily="system-ui, sans-serif"
        pointerEvents="none"
      >
        {comp.label}
        {value && ` · ${value}`}
      </text>

      {terminalPoints(comp).map((p, i) => (
        <circle
          key={i}
          cx={p.x * GRID}
          cy={p.y * GRID}
          r={4}
          className="cursor-crosshair fill-white stroke-slate-400 hover:fill-cyan-100 hover:stroke-cyan-600"
          strokeWidth={1.5}
          onPointerDown={(e) => onTerminalDown(e, p)}
        >
          <title>{def.terminals[i].name}</title>
        </circle>
      ))}
    </g>
  );
}

function Toolbar({
  tool,
  setTool,
  canUndo,
  canRedo,
  dispatch,
  zoom,
  zoomBy,
  resetView,
  hasSelection,
  canRotate,
  onRotate,
  onDelete,
  onNew,
  running,
  onToggleRun,
}: {
  tool: Tool;
  setTool: (t: Tool) => void;
  canUndo: boolean;
  canRedo: boolean;
  dispatch: (a: { type: "undo" } | { type: "redo" }) => void;
  zoom: number;
  zoomBy: (f: number) => void;
  resetView: () => void;
  hasSelection: boolean;
  canRotate: boolean;
  onRotate: () => void;
  onDelete: () => void;
  onNew: () => void;
  running: boolean;
  onToggleRun: () => void;
}) {
  const btn = "rounded-md border border-line bg-white px-2.5 py-1.5 text-sm hover:border-electric disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-white px-3 py-2">
      <div className="flex rounded-md border border-line p-0.5" role="group" aria-label="الأداة">
        {(
          [
            ["select", "تحديد"],
            ["wire", "سلك (W)"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tool === id}
            onClick={() => setTool(id)}
            className={`rounded px-2.5 py-1 text-sm ${tool === id ? "bg-navy text-white" : "text-muted hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <button type="button" className={btn} disabled={!canUndo} onClick={() => dispatch({ type: "undo" })} title="Ctrl+Z">
        تراجع
      </button>
      <button type="button" className={btn} disabled={!canRedo} onClick={() => dispatch({ type: "redo" })} title="Ctrl+Y">
        إعادة
      </button>
      <button type="button" className={btn} disabled={!canRotate} onClick={onRotate}>
        تدوير
      </button>
      <button type="button" className={btn} disabled={!hasSelection} onClick={onDelete}>
        حذف
      </button>

      <div className="flex items-center gap-1" dir="ltr">
        <button type="button" className={btn} onClick={() => zoomBy(1 / 1.2)} aria-label="تصغير">
          −
        </button>
        <button type="button" className={`${btn} min-w-14`} onClick={resetView} title="إعادة ضبط العرض">
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" className={btn} onClick={() => zoomBy(1.2)} aria-label="تكبير">
          +
        </button>
      </div>

      <button type="button" className={btn} onClick={onNew}>
        دارة جديدة
      </button>

      <div className="ms-auto flex items-center gap-2">
        <button
          type="button"
          aria-pressed={running}
          onClick={onToggleRun}
          className={`rounded-md px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90 ${running ? "bg-warn" : "bg-ok"}`}
        >
          {running ? "■ إيقاف" : "▶ تشغيل"}
        </button>
      </div>
    </div>
  );
}

const DC_NOTE =
  "نموذج مثالي: مولد بلا مقاومة داخلية، أسلاك بلا مقاومة، فولطمتر بمقاومة لانهائية، ومصباح بمقاومة ثابتة. انقر على عنصر لترى الشدة والتوتر فيه، وانقر على القاطعة لفتحها أو غلقها.";
const TIMER_NOTE =
  "NE555 مثالي: مقارنان بلا تأخير عتبتاهما ⅓ VCC و ⅔ VCC (من مجزئ داخلي 3 × 5 kΩ)، المخرج يبلغ VCC أو 0 V تقريبًا (في الدارة الحقيقية أقل من VCC بنحو 1.7 V)، والقلاب يبدأ بـ 0 عند التشغيل.";
const TRANSFORMER_NOTE =
  "المحول بنموذج كاب: محول مثالي نسبة تحويله m، تليه في الثانوي Rs و Xs (المقاومة وممانعة التسرب المرجعتان إلى الثانوي)، وفي الأولي Rf ∥ Xm (الضياعات الحديدية والتمغنط). لا إشباع مغناطيسي، وتيار الإقلاع يخمد خلال دور.";
const SWITCHING_NOTE =
  "نماذج مثالية: الثنائي المار توتره العتبة (0.7 V، و 2 V للـ LED) والمحصور لا يمر فيه تيار، وثنائي زينر عكسيًا توتره Vz. الترانزستور: محصور، أو خطي (VBE = 0.7 V و IC = β × IB)، أو مشبع (VCE = 0.2 V). MOSFET: قاطعة مغلقة إذا VGS > Vth. المرحل يُغلق تماسه عند 75 % من شدة وشيعته الاسمية ويفتحه تحت 25 %. الثايرستور والترياك: يقدحان بتيار زناد ≥ IGT (والثايرستور يحتاج VAK > 0)، ويبقيان مارّين حتى ينزل التيار إلى الصفر. وصلة الزناد مقاومة 100 Ω، ومولد النبضات منبع 5 V عبر 100 Ω متزامن مع المولد المتناوب.";
const MIXED_NOTE =
  "دارة مختلطة: البوابات والقلابات مثالية بلا مربطي تغذية، وتتغير القلابات عند الجبهة الصاعدة. المخرج المنطقي منبع 5 V (1) أو 0 V (0). المدخل المنطقي الموصول بالجزء الكهربائي يقرأ التوتر: حتى 0.8 V ⇐ 0، ومن 2 V ⇐ 1، وبينهما «؟». الأرضي مشترك بين الجزأين.";
const LOGIC_NOTE =
  "منطق مثالي: المستويان 0 و 1، و«؟» قيمة غير محددة (مدخل غير موصول أو ذاكرة بوابات لم تُضبط). البوابات بلا تأخير. القلابات D و T و JK و RSH والعداد والسجل تتغير عند الجبهة الصاعدة للساعة، وتبدأ بالحالة 0 عند التشغيل. انقر على المدخل المنطقي لتغيير قيمته.";

// لون السلك: أثناء محاكاة المنطق يتلون حسب قيمته (1 أخضر، 0 رمادي، ؟ متقطع).
function wireStyle(selected: boolean, value: LogicValue | undefined) {
  if (selected) return { stroke: "#0891b2", strokeWidth: 3 };
  if (value === 1) return { stroke: "#16a34a", strokeWidth: 3 };
  if (value === 0) return { stroke: "#64748b", strokeWidth: 2 };
  if (value === "X") return { stroke: "#94a3b8", strokeWidth: 2, strokeDasharray: "5 4" };
  return { stroke: "#3b4a5f", strokeWidth: 2 };
}

function StatusBar({ ok, issues, note }: { ok: boolean; issues: Issue[]; note: string }) {
  const tone = !ok
    ? "border-red-300 bg-red-50 text-red-900"
    : issues.length > 0
      ? "border-warn/40 bg-warn-soft text-ink"
      : "border-ok/30 bg-ok-soft text-ink";
  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className={`absolute inset-x-3 bottom-3 z-10 max-h-40 overflow-y-auto rounded-md border px-3 py-2 text-sm shadow-sm ${tone}`}
    >
      <p className="font-semibold">{ok ? "الدارة تعمل." : "لا يمكن تشغيل الدارة:"}</p>
      {issues.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 ps-5">
          {issues.map((issue, i) => (
            <li key={i}>{issue.message}</li>
          ))}
        </ul>
      )}
      {ok && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}
