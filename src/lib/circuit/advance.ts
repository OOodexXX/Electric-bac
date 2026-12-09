import type { ComponentKind } from "./catalog";
import { clockFrequencies, simulateLogic, type LogicState } from "./logic";
import { simulateMixed, type MixedState } from "./mixed";
import type { Circuit } from "./model";
import { isMixedCircuit } from "./run";
import { stepTransient, type ComponentResult, type DcState } from "./simulate";

// مرور الزمن في المختبر: المحرك يتقدم من زمن إلى آخر بخطوات لا تتجاوز أبدًا الخطوة القصوى التي
// تفرضها الدارة (docs/development-roadmap.md، EB-002). إذا احتاج التقدم المطلوب خطوات أكثر من
// MAX_STEPS_PER_TICK، أو استغرق حسابها أكثر من حد الزمن (Budget)، يتوقف المحرك عند ما حسبه فعلًا:
// الزمن المعروض هو الزمن المحسوب، والمحاكاة تجري أبطأ من السرعة المطلوبة بدل أن تكبر الخطوة بصمت
// فتفقد دقتها، أو تتجمد الصفحة.

// أكثر عدد من الخطوات في كل نبضة من مؤقت المحرر (كل 50 ms)، حتى لا تتجمد الصفحة.
export const MAX_STEPS_PER_TICK = 400;

// عناصر لها حالة تتغير مع الزمن، فتجري دارتها مع الزمن بدل حل واحد.
// (راسم الاهتزاز يعرض الإشارة مع الزمن، فيجري الزمن معه حتى في دارة ثابتة.)
export const isDynamic = (kind: ComponentKind) =>
  kind === "capacitor" || kind === "inductor" || kind === "timer555" || kind === "ac_source" || kind === "three_phase_source" || kind === "oscilloscope";

// أعلى تواتر لمولد متناوب في الدارة (0 إن لم يوجد).
export const acFrequency = (c: Circuit) =>
  Math.max(0, ...c.components.filter((x) => x.kind === "ac_source" || x.kind === "three_phase_source").map((x) => x.props.frequency as number));

// أطول خطوة للجزء الكهربائي: 1 ms، و 200 خطوة على الأقل في كل دور للمولد المتناوب. مع مكثفة أو وشيعة
// في المتناوب: 1000 خطوة، لأن طريقة أويلر العكسية تضيف ضياعًا وهميًا يزيح الطور (cos φ يخطئ بـ 0.8 %
// عند T/200، و 0.15 % عند T/1000). شبه المنحرف أدق لكنه يتذبذب بلا خمود في مكثفة موصولة مباشرة بخط.
export const maxAnalogStep = (c: Circuit) => {
  const f = acFrequency(c);
  if (f <= 0) return 1e-3;
  const reactive = c.components.some((x) => x.kind === "capacitor" || x.kind === "inductor");
  return Math.min(1e-3, 1 / ((reactive ? 1000 : 200) * f));
};

// أطول خطوة للجزء المنطقي: ربع دور أسرع ساعة، حتى لا تفوتنا أي جبهة. بلا ساعة: لا حد.
export const maxLogicStep = (c: Circuit) => {
  const f = clockFrequencies(c);
  return f.length ? 1 / (4 * Math.max(...f)) : Infinity;
};

// أطول خطوة مسموحة للدارة حسب المحرك الذي يجريها مع الزمن.
export function maxStepFor(c: Circuit): number {
  if (isMixedCircuit(c)) return Math.min(maxAnalogStep(c), maxLogicStep(c));
  if (c.components.some((x) => isDynamic(x.kind))) return maxAnalogStep(c);
  return maxLogicStep(c);
}

// خطة التقدم من from نحو target: steps خطوة متساوية طول كل منها dt ≤ maxDt، تنتهي عند end.
// limited: لم تكفِ maxSteps خطوة للوصول إلى target، فتنتهي الخطة قبله (end < target).
export type StepPlan = { dt: number; steps: number; end: number; limited: boolean };

export function planSteps(from: number, target: number, maxDt: number, maxSteps = MAX_STEPS_PER_TICK): StepPlan {
  const span = target - from;
  if (!(span > 0)) return { dt: 0, steps: 0, end: from, limited: false };
  // ceil يضمن span / needed ≤ maxDt (والسطر التالي يصحح خطأ التقريب العشري إن وُجد).
  // maxDt غير منتهٍ (دارة منطقية بلا ساعة): خطوة واحدة.
  let needed = Number.isFinite(maxDt) && maxDt > 0 ? Math.ceil(span / maxDt) : 1;
  if (span / needed > maxDt) needed += 1;
  if (needed <= maxSteps) return { dt: span / needed, steps: needed, end: target, limited: false };
  return { dt: maxDt, steps: maxSteps, end: from + maxSteps * maxDt, limited: true };
}

// حالة المحاكاة الجارية: حالة الجزء الكهربائي، وذاكرة الجزء المنطقي، والزمن الذي حُسب فعلًا.
export type SimClock = { dc: DcState; logic: LogicState; time: number };
export type Advance = SimClock & {
  // لم يبلغ المحرك الزمن المطلوب (حد الخطوات أو حد زمن الحساب في النبضة الواحدة).
  limited: boolean;
  // طول الخطوة الذي أُعطي للمحرك (0 إن لم تُنفذ أي خطوة). لا يتجاوز أبدًا maxStepFor.
  dt: number;
};
// يُستدعى بعد كل خطوة مقبولة (وكل خطوة جزئية حول قدح أو انقلاب)، لراسم الاهتزاز مثلًا.
export type Observe = (time: number, components: Record<string, ComponentResult>) => void;
// حد زمن الحساب (ms على ساعة الجهاز). دارة ثقيلة يتوقف حسابها عنده، فتبقى الصفحة تستجيب وتجري
// المحاكاة أبطأ (limited) بدل أن تتجمد. الخطوة الأولى تُحسب دائمًا، حتى يتقدم الزمن.
// now للاختبارات (ساعة مزيفة).
export type Budget = { ms: number; now?: () => number };

// يتقدم بالدارة من start.time نحو target. عند خطأ في خطوة يتوقف عند آخر خطوة صحيحة:
// الزمن المعروض لا يتجاوز أبدًا ما حسبه المحرك فعلًا.
export function advanceSimulation(circuit: Circuit, start: SimClock, target: number, observe?: Observe, budget?: Budget): Advance {
  const plan = planSteps(start.time, target, maxStepFor(circuit));
  const timeAt = (i: number) => (i === plan.steps ? plan.end : start.time + i * plan.dt);
  let { dc, logic } = start;
  let time = start.time;
  const now = budget?.now ?? (() => performance.now());
  const began = budget ? now() : 0;
  let outOfTime = false;
  const mayStep = (i: number) => {
    if (budget && i > 1 && now() - began > budget.ms) outOfTime = true;
    return !outOfTime;
  };
  const done = () => ({ dc, logic, time, limited: plan.limited || outOfTime, dt: time > start.time ? plan.dt : 0 });

  if (isMixedCircuit(circuit)) {
    // الحالة المختلطة تحمل أيضًا آخر مستويات الجسر، وهي التخمين الأول للخطوة التالية.
    let state: MixedState = { dc, logic };
    for (let i = 1; i <= plan.steps && mayStep(i); i++) {
      const t = timeAt(i);
      const r = simulateMixed(circuit, state, t, plan.dt);
      if (!r.ok) break;
      state = r.state;
      ({ dc, logic } = state);
      time = t;
      observe?.(t, r.components);
    }
    return done();
  }

  if (circuit.components.some((x) => isDynamic(x.kind))) {
    for (let i = 1; i <= plan.steps && mayStep(i); i++) {
      const t = timeAt(i);
      // stepTransient يحدد داخل الخطوة لحظة انقلاب قلاب NE555 أو قدح ثايرستور بدقة، ويعطي
      // كل خطوة جزئية للمراقب حتى تظهر القفزات بدقة على الراسم.
      const r = stepTransient(circuit, dc, plan.dt, undefined, 32, observe ? (sub) => observe(sub.state.time ?? t, sub.components) : undefined);
      if (!r.ok) break;
      dc = r.state;
      time = t;
    }
    return done();
  }

  for (let i = 1; i <= plan.steps && mayStep(i); i++) {
    const t = timeAt(i);
    const r = simulateLogic(circuit, logic, t);
    if (!r.ok) break;
    logic = r.state;
    time = t;
  }
  return done();
}
