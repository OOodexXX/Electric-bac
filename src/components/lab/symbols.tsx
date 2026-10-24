import type { ReactNode } from "react";
import type { ComponentKind } from "@/lib/circuit/catalog";
import type { PropValue } from "@/lib/circuit/model";

// رموز العناصر حسب المعيار الأوروبي (IEC)، مرسومة بالبكسل حول مركز العنصر.
// اللون من currentColor حتى يتلون الرمز عند تحديده.

const Line = ({ x1, y1, x2, y2, w }: { x1: number; y1: number; x2: number; y2: number; w?: number }) => (
  <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={w} />
);

const Label = ({ x, y, children, size = 11, anchor = "middle" }: { x: number; y: number; children: ReactNode; size?: number; anchor?: "start" | "middle" | "end" }) => (
  <text x={x} y={y} fontSize={size} textAnchor={anchor} dominantBaseline="central" fill="currentColor" stroke="none" fontFamily="system-ui, sans-serif">
    {children}
  </text>
);

// أسلاك قصيرة من طرفي العنصر الثنائي (±40) إلى جسمه (±inner).
const Leads = ({ inner }: { inner: number }) => (
  <>
    <Line x1={-40} y1={0} x2={-inner} y2={0} />
    <Line x1={inner} y1={0} x2={40} y2={0} />
  </>
);

type Pin = { name: string; x: number; y: number; clock?: boolean; inverted?: boolean };

// علبة دارة متكاملة: مستطيل، وأسلاك من حافته إلى كل طرف، وأسماء الأطراف بالداخل.
function Box({ x, y, w, h, title, pins }: { x: number; y: number; w: number; h: number; title?: string; pins: Pin[] }) {
  return (
    <>
      <rect x={x} y={y} width={w} height={h} rx={2} fill="var(--lab-body)" />
      {title && (
        <Label x={x + w / 2} y={y + 12} size={11}>
          {title}
        </Label>
      )}
      {pins.map((p) => {
        const left = p.x < x;
        const right = p.x > x + w;
        const top = p.y < y;
        const edge = left
          ? { x: x, y: p.y }
          : right
            ? { x: x + w, y: p.y }
            : top
              ? { x: p.x, y: y }
              : { x: p.x, y: y + h };
        const inward = left ? { dx: 9, dy: 0 } : right ? { dx: -9, dy: 0 } : top ? { dx: 0, dy: 10 } : { dx: 0, dy: -10 };
        return (
          <g key={`${p.x},${p.y}`}>
            <Line x1={p.x} y1={p.y} x2={edge.x} y2={edge.y} />
            {p.clock && (
              <polyline points={`${edge.x},${edge.y - 5} ${edge.x + 7},${edge.y} ${edge.x},${edge.y + 5}`} />
            )}
            <Label
              x={edge.x + inward.dx + (p.clock ? 6 : 0)}
              y={edge.y + inward.dy}
              size={9}
              anchor={left ? "start" : right ? "end" : "middle"}
            >
              {p.inverted ? <tspan textDecoration="overline">{p.name}</tspan> : p.name}
            </Label>
          </g>
        );
      })}
    </>
  );
}

function Gate({ symbol, negated, oneInput }: { symbol: string; negated?: boolean; oneInput?: boolean }) {
  const half = oneInput ? 20 : 30;
  return (
    <>
      {oneInput ? (
        <Line x1={-60} y1={0} x2={-24} y2={0} />
      ) : (
        <>
          <Line x1={-60} y1={-20} x2={-24} y2={-20} />
          <Line x1={-60} y1={20} x2={-24} y2={20} />
        </>
      )}
      <rect x={-24} y={-half} width={48} height={half * 2} rx={2} fill="var(--lab-body)" />
      <Label x={0} y={0} size={13}>
        {symbol}
      </Label>
      {negated ? (
        <>
          <circle cx={29} cy={0} r={5} fill="var(--lab-body)" />
          <Line x1={34} y1={0} x2={60} y2={0} />
        </>
      ) : (
        <Line x1={24} y1={0} x2={60} y2={0} />
      )}
    </>
  );
}

const Meter = ({ letter }: { letter: string }) => (
  <>
    <Leads inner={14} />
    <circle r={14} fill="var(--lab-body)" />
    <Label x={0} y={0} size={13}>
      {letter}
    </Label>
  </>
);

const DiodeBody = () => (
  <>
    <Leads inner={10} />
    <polygon points="-10,-10 -10,10 10,0" fill="var(--lab-body)" />
  </>
);

const Arrow = ({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  // تقريب إلى منزلتين: الخادم والمتصفح قد يختلفان في آخر رقم عشري، فيفشل الترطيب (hydration).
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const head = (da: number) => `${r2(x2 - 6 * Math.cos(a + da))},${r2(y2 - 6 * Math.sin(a + da))}`;
  return (
    <>
      <Line x1={x1} y1={y1} x2={x2} y2={y2} />
      <polygon points={`${x2},${y2} ${head(0.45)} ${head(-0.45)}`} fill="currentColor" />
    </>
  );
};

const flipFlopPins = (first: string, second: string, clockSecond: boolean): Pin[] => [
  { name: first, x: -60, y: -20 },
  { name: second, x: -60, y: 20, clock: clockSecond },
  { name: "Q", x: 60, y: -20 },
  { name: "Q", x: 60, y: 20, inverted: true },
];

const fourOutputs: Pin[] = [0, 1, 2, 3].map((i) => ({ name: `Q${i}`, x: 60, y: -60 + i * 40 }));

export function ComponentSymbol({ kind, props = {} }: { kind: ComponentKind; props?: Record<string, PropValue> }) {
  switch (kind) {
    case "dc_source":
      return (
        <>
          <Leads inner={5} />
          <Line x1={-5} y1={-14} x2={-5} y2={14} />
          <Line x1={5} y1={-7} x2={5} y2={7} w={4} />
          <Label x={-16} y={-14}>+</Label>
          <Label x={16} y={-14}>−</Label>
        </>
      );
    case "resistor":
      return (
        <>
          <Leads inner={20} />
          <rect x={-20} y={-7} width={40} height={14} fill="var(--lab-body)" />
        </>
      );
    case "rheostat":
      return (
        <>
          <Leads inner={20} />
          <rect x={-20} y={-7} width={40} height={14} fill="var(--lab-body)" />
          <Arrow x1={-18} y1={16} x2={20} y2={-16} />
        </>
      );
    case "switch": {
      const closed = props.closed === true;
      return (
        <>
          <Leads inner={14} />
          <circle cx={-14} cy={0} r={2.5} fill="currentColor" />
          <circle cx={14} cy={0} r={2.5} fill="currentColor" />
          {closed ? <Line x1={-14} y1={0} x2={14} y2={0} w={2.5} /> : <Line x1={-14} y1={0} x2={12} y2={-13} w={2.5} />}
        </>
      );
    }
    case "push_button": {
      const y = props.pressed === true ? 0 : -8;
      return (
        <>
          <Leads inner={14} />
          <circle cx={-14} cy={0} r={2.5} fill="currentColor" />
          <circle cx={14} cy={0} r={2.5} fill="currentColor" />
          <Line x1={-16} y1={y} x2={16} y2={y} w={2.5} />
          <Line x1={0} y1={y} x2={0} y2={-17} />
          <Line x1={-7} y1={-17} x2={7} y2={-17} />
        </>
      );
    }
    case "lamp":
      return (
        <>
          <Leads inner={12} />
          <circle r={12} fill="var(--lab-body)" />
          <Line x1={-8.5} y1={-8.5} x2={8.5} y2={8.5} />
          <Line x1={-8.5} y1={8.5} x2={8.5} y2={-8.5} />
        </>
      );
    case "ground":
      return (
        <>
          <Line x1={0} y1={0} x2={0} y2={10} />
          <Line x1={-12} y1={10} x2={12} y2={10} />
          <Line x1={-8} y1={15} x2={8} y2={15} />
          <Line x1={-4} y1={20} x2={4} y2={20} />
        </>
      );
    case "ammeter":
      return <Meter letter="A" />;
    case "voltmeter":
      return <Meter letter="V" />;
    case "oscilloscope":
      return (
        <>
          <Line x1={-60} y1={-20} x2={-40} y2={-20} />
          <Line x1={-60} y1={20} x2={-40} y2={20} />
          <Line x1={0} y1={40} x2={0} y2={60} />
          <rect x={-40} y={-40} width={80} height={80} rx={4} fill="var(--lab-body)" />
          <rect x={-30} y={-30} width={60} height={44} rx={2} />
          <path d="M -26 -8 C -18 -26, -10 -26, -2 -8 S 14 10, 22 -8" />
          <Label x={-33} y={-20} size={9} anchor="start">Y1</Label>
          <Label x={-33} y={26} size={9} anchor="start">Y2</Label>
        </>
      );
    case "logic_input":
      return (
        <>
          <rect x={-24} y={-12} width={32} height={24} rx={3} fill="var(--lab-body)" />
          <Label x={-8} y={0} size={13}>
            {props.high === true ? "1" : "0"}
          </Label>
          <Line x1={8} y1={0} x2={40} y2={0} />
        </>
      );
    case "logic_probe":
      return (
        <>
          <Line x1={-40} y1={0} x2={-12} y2={0} />
          <circle cx={0} cy={0} r={12} fill="var(--lab-body)" />
          <Line x1={-6} y1={-6} x2={6} y2={6} />
          <Line x1={-6} y1={6} x2={6} y2={-6} />
        </>
      );
    case "not_gate":
      return <Gate symbol="1" negated oneInput />;
    case "and_gate":
      return <Gate symbol="&" />;
    case "or_gate":
      return <Gate symbol="≥1" />;
    case "nand_gate":
      return <Gate symbol="&" negated />;
    case "nor_gate":
      return <Gate symbol="≥1" negated />;
    case "xor_gate":
      return <Gate symbol="=1" />;
    case "rs_latch":
      return <Box x={-40} y={-40} w={80} h={80} title="RS" pins={flipFlopPins("S", "R", false)} />;
    case "d_flipflop":
      return <Box x={-40} y={-40} w={80} h={80} title="D" pins={flipFlopPins("D", "C", true)} />;
    case "jk_flipflop":
      return (
        <Box
          x={-40}
          y={-60}
          w={80}
          h={120}
          title="JK"
          pins={[
            { name: "J", x: -60, y: -40 },
            { name: "C", x: -60, y: 0, clock: true },
            { name: "K", x: -60, y: 40 },
            { name: "Q", x: 60, y: -20 },
            { name: "Q", x: 60, y: 20, inverted: true },
          ]}
        />
      );
    case "counter4":
      return (
        <Box
          x={-40}
          y={-80}
          w={80}
          h={160}
          title="CTR4"
          pins={[{ name: "C", x: -60, y: -20, clock: true }, { name: "R", x: -60, y: 20 }, ...fourOutputs]}
        />
      );
    case "shift_register4":
      return (
        <Box
          x={-40}
          y={-80}
          w={80}
          h={160}
          title="SRG4"
          pins={[{ name: "D", x: -60, y: -20 }, { name: "C", x: -60, y: 20, clock: true }, ...fourOutputs]}
        />
      );
    case "capacitor":
      return (
        <>
          <Leads inner={5} />
          <Line x1={-5} y1={-14} x2={-5} y2={14} w={2.5} />
          <Line x1={5} y1={-14} x2={5} y2={14} w={2.5} />
        </>
      );
    case "inductor":
      return (
        <>
          <Leads inner={24} />
          <path d="M -24 0 a 6 6 0 0 1 12 0 a 6 6 0 0 1 12 0 a 6 6 0 0 1 12 0 a 6 6 0 0 1 12 0" />
        </>
      );
    case "timer555":
      return (
        <Box
          x={-60}
          y={-60}
          w={120}
          h={120}
          title="555"
          pins={[
            { name: "TRIG", x: -80, y: -40 },
            { name: "THR", x: -80, y: 0 },
            { name: "DIS", x: -80, y: 40 },
            { name: "OUT", x: 80, y: -40 },
            { name: "RST", x: 80, y: 0 },
            { name: "CV", x: 80, y: 40 },
            { name: "VCC", x: 0, y: -80 },
            { name: "GND", x: 0, y: 80 },
          ]}
        />
      );
    case "diode":
      return (
        <>
          <DiodeBody />
          <Line x1={10} y1={-10} x2={10} y2={10} />
        </>
      );
    case "zener":
      return (
        <>
          <DiodeBody />
          <polyline points="5,-14 10,-10 10,10 15,14" />
        </>
      );
    case "led":
      return (
        <>
          <DiodeBody />
          <Line x1={10} y1={-10} x2={10} y2={10} />
          <Arrow x1={0} y1={-12} x2={9} y2={-23} />
          <Arrow x1={8} y1={-9} x2={17} y2={-20} />
        </>
      );
    case "npn":
      return (
        <>
          <circle cx={4} cy={0} r={22} fill="var(--lab-body)" />
          <Line x1={-40} y1={0} x2={-6} y2={0} />
          <Line x1={-6} y1={-13} x2={-6} y2={13} w={3} />
          <Line x1={-6} y1={-6} x2={20} y2={-20} />
          <Line x1={20} y1={-20} x2={20} y2={-40} />
          <Arrow x1={-6} y1={6} x2={16} y2={18} />
          <Line x1={16} y1={18} x2={20} y2={20} />
          <Line x1={20} y1={20} x2={20} y2={40} />
        </>
      );
    case "nmos":
      return (
        <>
          <Line x1={-40} y1={0} x2={-10} y2={0} />
          <Line x1={-10} y1={-14} x2={-10} y2={14} />
          <Line x1={-4} y1={-16} x2={-4} y2={-8} w={3} />
          <Line x1={-4} y1={-4} x2={-4} y2={4} w={3} />
          <Line x1={-4} y1={8} x2={-4} y2={16} w={3} />
          <polyline points="-4,-12 20,-12 20,-40" />
          <polyline points="-4,12 20,12 20,40" />
          <Arrow x1={20} y1={0} x2={-1} y2={0} />
          <Line x1={20} y1={0} x2={20} y2={12} />
        </>
      );
    case "thyristor":
      return (
        <>
          <DiodeBody />
          <Line x1={10} y1={-10} x2={10} y2={10} />
          <polyline points="10,6 20,18 20,40" />
        </>
      );
    case "opamp":
      return (
        <>
          <Line x1={-60} y1={-20} x2={-36} y2={-20} />
          <Line x1={-60} y1={20} x2={-36} y2={20} />
          <polygon points="-36,-36 -36,36 36,0" fill="var(--lab-body)" />
          <Line x1={36} y1={0} x2={60} y2={0} />
          <Label x={-28} y={-20} size={13}>−</Label>
          <Label x={-28} y={20} size={13}>+</Label>
        </>
      );
    case "ac_source":
      return (
        <>
          <Leads inner={14} />
          <circle r={14} fill="var(--lab-body)" />
          <path d="M -8 0 C -6 -10, -2 -10, 0 0 S 6 10, 8 0" />
        </>
      );
    case "gate_driver":
      // علبة فيها نبضة مستطيلة، والطرف G يسارًا.
      return (
        <>
          <Leads inner={20} />
          <rect x={-20} y={-12} width={40} height={24} rx={3} fill="var(--lab-body)" />
          <polyline points="-14,6 -6,6 -6,-6 0,-6 0,6 14,6" strokeWidth={1.5} />
          <text x={-30} y={-6} fontSize={9} fill="currentColor" stroke="none" textAnchor="middle">
            G
          </text>
        </>
      );
    case "transformer":
      return (
        <>
          <polyline points="-60,-40 -16,-40 -16,-24" />
          <polyline points="-60,40 -16,40 -16,24" />
          <polyline points="60,-40 16,-40 16,-24" />
          <polyline points="60,40 16,40 16,24" />
          <path d="M -16 -24 a 6 6 0 0 1 0 12 a 6 6 0 0 1 0 12 a 6 6 0 0 1 0 12 a 6 6 0 0 1 0 12" />
          <path d="M 16 -24 a 6 6 0 0 0 0 12 a 6 6 0 0 0 0 12 a 6 6 0 0 0 0 12 a 6 6 0 0 0 0 12" />
          <Line x1={-3} y1={-28} x2={-3} y2={28} />
          <Line x1={3} y1={-28} x2={3} y2={28} />
        </>
      );
    case "wattmeter":
      return (
        <>
          <Leads inner={16} />
          <circle r={16} fill="var(--lab-body)" />
          <Line x1={-16} y1={0} x2={16} y2={0} w={1} />
          <Label x={0} y={-7} size={11}>W</Label>
          <polyline points="-20,40 -20,24 -9,13" />
          <polyline points="20,40 20,24 9,13" />
        </>
      );
    case "clock":
      return (
        <>
          <rect x={-24} y={-12} width={32} height={24} rx={3} fill="var(--lab-body)" />
          <polyline points="-19,5 -14,5 -14,-5 -8,-5 -8,5 -2,5 -2,-5 3,-5" strokeWidth={1.5} />
          <Line x1={8} y1={0} x2={40} y2={0} />
        </>
      );
    case "t_flipflop":
      return <Box x={-40} y={-40} w={80} h={80} title="T" pins={flipFlopPins("T", "C", true)} />;
    case "rsh_flipflop":
      return (
        <Box
          x={-40}
          y={-60}
          w={80}
          h={120}
          title="RSH"
          pins={[
            { name: "S", x: -60, y: -40 },
            { name: "H", x: -60, y: 0, clock: true },
            { name: "R", x: -60, y: 40 },
            { name: "Q", x: 60, y: -20 },
            { name: "Q", x: 60, y: 20, inverted: true },
          ]}
        />
      );
    case "relay":
      return (
        <>
          <polyline points="-60,-20 -26,-20 -26,-14" />
          <polyline points="-60,20 -26,20 -26,14" />
          <rect x={-36} y={-14} width={20} height={28} fill="var(--lab-body)" />
          <polyline points="60,-20 30,-20 30,-12" />
          <polyline points="60,20 30,20 30,12" />
          {props.energized === true ? <Line x1={30} y1={12} x2={30} y2={-12} w={2.5} /> : <Line x1={30} y1={12} x2={20} y2={-8} w={2.5} />}
          <line x1={-16} y1={0} x2={24} y2={0} strokeWidth={1} strokeDasharray="3 3" />
        </>
      );
    case "triac":
      return (
        <>
          <Leads inner={10} />
          <Line x1={-10} y1={-14} x2={-10} y2={14} />
          <Line x1={10} y1={-14} x2={10} y2={14} />
          <polygon points="-10,-12 -10,0 10,-6" fill="var(--lab-body)" />
          <polygon points="10,0 10,12 -10,6" fill="var(--lab-body)" />
          <polyline points="-10,10 -20,20 -20,40" />
        </>
      );
    case "optotriac":
      return (
        <>
          <Box
            x={-40}
            y={-36}
            w={80}
            h={72}
            pins={[
              { name: "A", x: -60, y: -20 },
              { name: "K", x: -60, y: 20 },
              { name: "A1", x: 60, y: -20 },
              { name: "A2", x: 60, y: 20 },
            ]}
          />
          <polygon points="-14,-6 -2,-6 -8,4" fill="var(--lab-body)" />
          <Line x1={-14} y1={4} x2={-2} y2={4} />
          <Arrow x1={0} y1={-2} x2={10} y2={-2} />
          <Arrow x1={0} y1={4} x2={10} y2={4} />
        </>
      );
    case "darlington":
      return (
        <>
          <circle cx={4} cy={0} r={24} fill="var(--lab-body)" />
          <Line x1={-40} y1={0} x2={-14} y2={0} />
          <Line x1={-14} y1={-10} x2={-14} y2={10} w={3} />
          <polyline points="-14,-5 -4,-14 20,-14" />
          <Arrow x1={-14} y1={5} x2={-4} y2={11} />
          <Line x1={-2} y1={6} x2={-2} y2={24} w={3} />
          <Line x1={-2} y1={10} x2={20} y2={-2} />
          <Arrow x1={-2} y1={20} x2={14} y2={30} />
          <polyline points="14,30 20,34 20,40" />
          <Line x1={20} y1={-40} x2={20} y2={-2} />
        </>
      );
    case "inductive_sensor":
    case "capacitive_sensor":
      return (
        <>
          <Line x1={-40} y1={-20} x2={-24} y2={-20} />
          <Line x1={-40} y1={20} x2={-24} y2={20} />
          <Line x1={24} y1={0} x2={40} y2={0} />
          <rect x={-24} y={-28} width={48} height={56} rx={3} fill="var(--lab-body)" />
          <polygon points="0,-16 14,0 0,16 -14,0" />
          {kind === "inductive_sensor" ? (
            <path d="M -6 0 a 3 3 0 0 1 6 0 a 3 3 0 0 1 6 0" strokeWidth={1.5} />
          ) : (
            <>
              <Line x1={-3} y1={-6} x2={-3} y2={6} w={1.5} />
              <Line x1={3} y1={-6} x2={3} y2={6} w={1.5} />
            </>
          )}
          <Label x={-19} y={-20} size={8} anchor="start">+</Label>
          <Label x={-19} y={20} size={8} anchor="start">−</Label>
        </>
      );
    case "async_motor":
      return (
        <>
          <Line x1={-20} y1={-60} x2={-20} y2={-17} />
          <Line x1={0} y1={-60} x2={0} y2={-26} />
          <Line x1={20} y1={-60} x2={20} y2={-17} />
          <circle r={26} fill="var(--lab-body)" />
          <Label x={0} y={-6} size={14}>M</Label>
          <Label x={0} y={10} size={11}>3~</Label>
        </>
      );
    case "stepper_motor":
      return (
        <>
          {[-60, -20, 20, 60].map((y) => (
            <Line key={y} x1={-60} y1={y} x2={-40} y2={y} />
          ))}
          <rect x={-40} y={-64} width={72} height={128} rx={4} fill="var(--lab-body)" />
          <circle cx={-4} cy={0} r={22} />
          <Label x={-4} y={-6} size={13}>M</Label>
          <polyline points="-14,10 -10,10 -10,4 -4,4 -4,10 2,10 2,4 6,4" strokeWidth={1.5} />
        </>
      );
    case "three_phase_source":
      return (
        <>
          <rect x={-36} y={-70} width={72} height={140} rx={4} fill="var(--lab-body)" />
          <Label x={-4} y={0} size={14}>3~</Label>
          {["L1", "L2", "L3", "N"].map((name, i) => {
            const y = -60 + i * 40;
            return (
              <g key={name}>
                <Line x1={36} y1={y} x2={60} y2={y} />
                <Label x={30} y={y} size={9} anchor="end">
                  {name}
                </Label>
              </g>
            );
          })}
        </>
      );
  }
}
