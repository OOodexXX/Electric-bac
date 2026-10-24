import { GRID, getDef } from "@/lib/circuit/catalog";
import { computeNets, rotatePoint, type Circuit } from "@/lib/circuit/model";
import { ComponentSymbol } from "./symbols";

// صورة ثابتة لدارة (بلا تفاعل): تُستعمل في بطاقات القوالب وصفحات الدروس. تعمل على الخادم أيضًا.

export function CircuitPreview({ circuit, className }: { circuit: Circuit; className?: string }) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const c of circuit.components) {
    const { box } = getDef(c.kind);
    for (const p of [
      { x: box.x, y: box.y },
      { x: box.x + box.w, y: box.y + box.h },
    ]) {
      const r = rotatePoint(p, c.rotation);
      xs.push(c.x * GRID + r.x);
      ys.push(c.y * GRID + r.y);
    }
  }
  for (const w of circuit.wires) {
    xs.push(w.a.x * GRID, w.b.x * GRID);
    ys.push(w.a.y * GRID, w.b.y * GRID);
  }
  if (xs.length === 0) return null;
  const pad = 16;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const width = Math.max(...xs) - minX + pad;
  const height = Math.max(...ys) - minY + pad;
  const junctions = computeNets(circuit).junctions;

  return (
    <svg
      viewBox={`${minX} ${minY} ${width} ${height}`}
      className={className}
      role="img"
      aria-label="مخطط الدارة"
      fill="none"
      stroke="#1e293b"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ ["--lab-body" as string]: "#ffffff" }}
    >
      {circuit.wires.map((w) => (
        <line key={w.id} x1={w.a.x * GRID} y1={w.a.y * GRID} x2={w.b.x * GRID} y2={w.b.y * GRID} stroke="#3b4a5f" />
      ))}
      {junctions.map((p) => (
        <circle key={`${p.x},${p.y}`} cx={p.x * GRID} cy={p.y * GRID} r={3.5} fill="#3b4a5f" stroke="none" />
      ))}
      {circuit.components.map((c) => (
        <g key={c.id} transform={`translate(${c.x * GRID} ${c.y * GRID}) rotate(${c.rotation * 90})`} color="#1e293b">
          <ComponentSymbol kind={c.kind} props={c.props} />
        </g>
      ))}
    </svg>
  );
}
