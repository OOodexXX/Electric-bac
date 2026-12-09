import sequentialLogic from "./sequential-logic";
import controlAutomation from "./control-automation";
import microcontrollers from "./microcontrollers";
import energyConversion from "./energy-conversion";
import threePhaseAc from "./three-phase-ac";
import powerMotors from "./power-motors";
import powerAmplification from "./power-amplification";
import signalAcquisition from "./signal-acquisition";

// ملفات التمارين، حسب slug المحور. لإضافة تمارين محور: ملف جديد بالصيغة نفسها، ثم سطر هنا.
// اختبار src/lib/exercises/exercises.test.ts يتحقق من كل ملف.
export const EXERCISE_SOURCES: Record<string, string> = {
  "sequential-logic": sequentialLogic,
  "control-automation": controlAutomation,
  microcontrollers: microcontrollers,
  "energy-conversion": energyConversion,
  "three-phase-ac": threePhaseAc,
  "power-motors": powerMotors,
  "power-amplification": powerAmplification,
  "signal-acquisition": signalAcquisition,
};
