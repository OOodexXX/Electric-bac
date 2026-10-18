"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { GRID, getDef, type ComponentKind } from "@/lib/circuit/catalog";
import {
  computeNets,
  editorReducer,
  initHistory,
  rotatePoint,
  routeWire,
  terminalPoints,
  type CircuitComponent,
  type Point,
} from "@/lib/circuit/model";
import { parseCircuit, serializeCircuit, STORAGE_KEY } from "@/lib/circuit/storage";
import { formatSI } from "@/lib/circuit/units";
import { Palette } from "./Palette";
import { PropertiesPanel, type Selection } from "./PropertiesPanel";
import { ComponentSymbol } from "./symbols";

type Tool = "select" | "wire";
type View = { x: number; y: number; zoom: number };

type Drag =
  | { kind: "move"; id: string; startWorld: Point; origin: Point; to: Point }
  | { kind: "pan"; startClient: Point; startView: View }
  | { kind: "wire"; from: Point; to: Point }
  | null;

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 3;
const WORLD = 40000; // حجم خلفية الشبكة بالبكسل

const toGrid = (world: Point): Point => ({ x: Math.round(world.x / GRID), y: Math.round(world.y / GRID) });

export function CircuitEditor() {
  const [history, dispatch] = useReducer(editorReducer, undefined, () => initHistory());
  const circuit = history.present;

  const [tool, setTool] = useState<Tool>("select");
  const [placing, setPlacing] = useState<ComponentKind | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  const [drag, setDrag] = useState<Drag>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [loaded, setLoaded] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  // تحميل الدارة المحفوظة في المتصفح، ثم الحفظ بعد كل تعديل.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const parsed = saved ? parseCircuit(saved) : null;
      if (parsed) dispatch({ type: "load", circuit: parsed });
    } catch {
      // التخزين غير متاح (نافذة خاصة مثلًا): نبدأ بلوحة فارغة.
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage متاح في المتصفح فقط
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, serializeCircuit(circuit));
    } catch {
      // نتجاهل: الحفظ ميزة إضافية.
    }
  }, [circuit, loaded]);

  const nets = useMemo(() => computeNets(circuit), [circuit]);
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
      dispatch({ type: "add", kind: placing, at });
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
    if (tool === "wire") {
      const at = toGrid(toWorld(e.clientX, e.clientY));
      setDrag({ kind: "wire", from: at, to: at });
    } else {
      setDrag({ kind: "move", id: comp.id, startWorld: toWorld(e.clientX, e.clientY), origin: { x: comp.x, y: comp.y }, to: { x: comp.x, y: comp.y } });
    }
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
    } else {
      setDrag({ ...drag, to: toGrid(world) });
    }
  };

  const onPointerUp = () => {
    if (drag?.kind === "move" && (drag.to.x !== drag.origin.x || drag.to.y !== drag.origin.y)) {
      dispatch({ type: "move", id: drag.id, to: drag.to });
    } else if (drag?.kind === "wire") {
      dispatch({ type: "wire", from: drag.from, to: drag.to });
    }
    setDrag(null);
  };

  const newCircuit = () => {
    if (circuit.components.length + circuit.wires.length === 0) return;
    if (!window.confirm("مسح اللوحة والبدء بدارة جديدة؟ يمكنك التراجع بـ Ctrl+Z.")) return;
    dispatch({ type: "remove", ids: [...circuit.components.map((c) => c.id), ...circuit.wires.map((w) => w.id)] });
    setSelection(null);
  };

  // ---------- العرض ----------

  const wirePreview = drag?.kind === "wire" ? routeWire(circuit, drag.from, drag.to) : [];
  const svgCursor = placing ? "copy" : drag?.kind === "pan" ? "grabbing" : tool === "wire" ? "crosshair" : "default";

  return (
    <div
      className="grid min-h-[calc(100dvh-4rem)] grid-cols-1 lg:grid-cols-[15rem_1fr_16rem]"
      style={{ ["--lab-body" as string]: "#ffffff" }}
    >
      <aside className="order-3 max-h-[60vh] overflow-y-auto border-line bg-white p-3 lg:order-none lg:max-h-[calc(100dvh-4rem)] lg:border-e">
        <Palette
          placing={placing}
          onPick={(kind) => {
            setPlacing(kind);
            setSelection(null);
          }}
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
            onPointerCancel={() => setDrag(null)}
            onPointerLeave={() => setCursor(null)}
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
                  <g key={w.id} onPointerDown={(e) => onWireDown(e, w.id)} className="cursor-pointer">
                    <line x1={w.a.x * GRID} y1={w.a.y * GRID} x2={w.b.x * GRID} y2={w.b.y * GRID} stroke="transparent" strokeWidth={12} />
                    <line
                      x1={w.a.x * GRID}
                      y1={w.a.y * GRID}
                      x2={w.b.x * GRID}
                      y2={w.b.y * GRID}
                      stroke={selected ? "#0891b2" : "#3b4a5f"}
                      strokeWidth={selected ? 3 : 2}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}

              {nets.junctions.map((p) => (
                <circle key={`${p.x},${p.y}`} cx={p.x * GRID} cy={p.y * GRID} r={3.5} fill="#3b4a5f" pointerEvents="none" />
              ))}

              {/* العناصر */}
              {circuit.components.map((comp) => {
                const moving = drag?.kind === "move" && drag.id === comp.id;
                const shown = moving ? { ...comp, x: drag.to.x, y: drag.to.y } : comp;
                return (
                  <PlacedComponent
                    key={comp.id}
                    comp={shown}
                    selected={selection?.type === "component" && selection.id === comp.id}
                    dimmed={moving}
                    onDown={(e) => onComponentDown(e, comp)}
                    onTerminalDown={onTerminalDown}
                  />
                );
              })}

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
              {placing && cursor && (
                <g transform={`translate(${cursor.x * GRID} ${cursor.y * GRID})`} opacity={0.45} pointerEvents="none" fill="none" stroke="#0891b2" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" color="#0891b2">
                  <ComponentSymbol kind={placing} />
                </g>
              )}

              {/* نقطة الشبكة تحت المؤشر في وضع السلك */}
              {tool === "wire" && cursor && !drag && (
                <circle cx={cursor.x * GRID} cy={cursor.y * GRID} r={4} fill="none" stroke="#0891b2" strokeWidth={1.5} pointerEvents="none" />
              )}
            </g>
          </svg>

          {circuit.components.length === 0 && circuit.wires.length === 0 && !placing && (
            <div dir="rtl" className="pointer-events-none absolute inset-x-0 top-6 mx-auto w-fit rounded-md bg-white/90 px-4 py-2 text-sm text-muted shadow-sm">
              اللوحة فارغة. اختر عنصرًا من القائمة لتبدأ.
            </div>
          )}
        </div>
      </section>

      <aside className="order-2 border-line bg-white p-3 lg:order-none lg:border-s">
        <PropertiesPanel
          selected={selectedComponent}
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
  onDown,
  onTerminalDown,
}: {
  comp: CircuitComponent;
  selected: boolean;
  dimmed: boolean;
  onDown: (e: ReactPointerEvent) => void;
  onTerminalDown: (e: ReactPointerEvent, p: Point) => void;
}) {
  const def = getDef(comp.kind);
  const color = selected ? "#0891b2" : "#1e293b";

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
        <ComponentSymbol kind={comp.kind} props={comp.props} />
      </g>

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
        <span className="hidden text-xs text-muted sm:inline">المحرك يأتي في المهمة التالية</span>
        <button
          type="button"
          disabled
          className="rounded-md bg-ok px-4 py-1.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
          title="محرك المحاكاة لم يُبنَ بعد"
        >
          ▶ تشغيل
        </button>
      </div>
    </div>
  );
}
