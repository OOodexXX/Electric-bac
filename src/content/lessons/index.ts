import automatedSystemStructure from "./automated-system-structure";
import memoryElectrical from "./memory-electrical";
import memoryElectronic from "./memory-electronic";
import rsLatch from "./rs-latch";
import synchronousFlipflops from "./synchronous-flipflops";
import ne555 from "./ne555";
import ne555Clock from "./ne555-clock";
import logicGateClock from "./logic-gate-clock";
import registersD from "./registers-d";
import register74198 from "./register-74198";
import asyncCounterJk from "./async-counter-jk";
import counter7490 from "./counter-7490";
import timerRc from "./timer-rc";
import timerCounters from "./timer-counters";
import timerNe555 from "./timer-ne555";

// ملفات محتوى الدروس، حسب slug الدرس في المنهج. لإضافة درس: ملف جديد هنا بالصيغة نفسها،
// ثم سطر في هذا الجدول. اختبار src/lib/lessons/lessons.test.ts يتحقق من كل ملف.
export const LESSON_SOURCES: Record<string, string> = {
  "automated-system-structure": automatedSystemStructure,
  "memory-electrical": memoryElectrical,
  "memory-electronic": memoryElectronic,
  "rs-latch": rsLatch,
  "synchronous-flipflops": synchronousFlipflops,
  ne555: ne555,
  "ne555-clock": ne555Clock,
  "logic-gate-clock": logicGateClock,
  "registers-d": registersD,
  "register-74198": register74198,
  "async-counter-jk": asyncCounterJk,
  "counter-7490": counter7490,
  "timer-rc": timerRc,
  "timer-counters": timerCounters,
  "timer-ne555": timerNe555,
};
