// قراءة وكتابة القيم بالبادئات الدولية: "4.7k" ↔ 4700 ، "100u" ↔ 0.0001.

const PREFIXES: Record<string, number> = {
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  µ: 1e-6,
  μ: 1e-6,
  m: 1e-3,
  "": 1,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
};

const NUMBER = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([pnuµμmkKMG]?)$/;

// يُرجع null إذا لم يكن النص عددًا صالحًا. يقبل الفاصلة العشرية والوحدة في آخر النص.
export function parseSI(text: string, unit = ""): number | null {
  let s = text.trim().replace(",", ".");
  if (unit && s.endsWith(unit)) s = s.slice(0, -unit.length).trim();
  const match = NUMBER.exec(s);
  if (!match) return null;
  const value = Number(match[1]) * PREFIXES[match[2]];
  return Number.isFinite(value) ? value : null;
}

const STEPS: [number, string][] = [
  [1e9, "G"],
  [1e6, "M"],
  [1e3, "k"],
  [1, ""],
  [1e-3, "m"],
  [1e-6, "µ"],
  [1e-9, "n"],
  [1e-12, "p"],
];

export function formatSI(value: number, unit = ""): string {
  const abs = Math.abs(value);
  const [factor, prefix] =
    abs === 0 ? [1, ""] : (STEPS.find(([f]) => abs >= f * 0.9995) ?? STEPS[STEPS.length - 1]);
  const scaled = Number((value / factor).toPrecision(3));
  const suffix = prefix + unit;
  return suffix ? `${scaled} ${suffix}` : `${scaled}`;
}
