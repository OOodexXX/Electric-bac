import type { Axis, CurriculumVersion, Lesson } from "./types";

// بيانات تطوير مؤقتة منقولة من docs/curriculum.md.
// ليست المنهج الرسمي. ستُنقل إلى Firestore وتُدار من لوحة الإدارة لاحقًا.

export const DRAFT_VERSION: CurriculumVersion = {
  id: "draft-2026",
  title: "خريطة المنهج الأولية",
  schoolYear: "السنة الثالثة ثانوي",
  stream: "تقني رياضي — هندسة كهربائية",
  status: "draft",
  provisional: true,
  sourceNote:
    "المحاور من القسم 7 في docs/spec.md، والدروس من قائمة دروس خارجية. التوزيع اجتهاد مبدئي يحتاج إلى مراجعة مع التوزيع السنوي الرسمي.",
};

const v = DRAFT_VERSION.id;

export const DRAFT_AXES: Axis[] = [
  { id: "axis-1", versionId: v, slug: "sequential-logic", order: 1, title: "المنطق التعاقبي ووظيفة الذاكرة" },
  { id: "axis-2", versionId: v, slug: "control-automation", order: 2, title: "وظيفة التحكم والأنظمة الآلية" },
  { id: "axis-3", versionId: v, slug: "microcontrollers", order: 3, title: "المنطق المبرمج والمتحكمات الدقيقة" },
  { id: "axis-4", versionId: v, slug: "power-amplification", order: 4, title: "تضخيم الاستطاعة" },
  { id: "axis-5", versionId: v, slug: "signal-acquisition", order: 5, title: "اكتساب المعلومات وتحويل الإشارات" },
  { id: "axis-6", versionId: v, slug: "energy-conversion", order: 6, title: "تحويل الطاقة الكهربائية" },
  { id: "axis-7", versionId: v, slug: "three-phase-ac", order: 7, title: "التيار المتناوب ثلاثي الطور" },
  { id: "axis-8", versionId: v, slug: "power-motors", order: 8, title: "وظيفة الاستطاعة والمحركات الكهربائية" },
];

function lesson(
  axisId: string,
  order: number,
  slug: string,
  title: string,
  frenchTerm?: string,
): Lesson {
  return { id: `lesson-${slug}`, versionId: v, axisId, slug, order, title, frenchTerm, status: "draft" };
}

export const DRAFT_LESSONS: Lesson[] = [
  lesson("axis-1", 1, "memory-function", "وظيفة الذاكرة", "Fonction mémoire"),
  lesson("axis-1", 2, "synchronous-flip-flops", "القلابات التزامنية", "Bascules synchrones"),
  lesson("axis-1", 3, "registers", "السجلات", "Registres"),
  lesson("axis-1", 4, "asynchronous-counters", "العدادات اللاتزامنية", "Compteurs asynchrones"),
  lesson("axis-1", 5, "timers", "المؤجلات", "Temporisateurs"),

  lesson("axis-2", 1, "point-of-view", "مفهوم وجهة نظر", "Point de vue"),
  lesson("axis-2", 2, "multitask-grafcet", "المتمن متعدد الأشغولات", "GRAFCET multitâche"),
  lesson("axis-2", 3, "grafcet-implementation", "تجسيد المتمن في التكنولوجيا", "Matérialisation du GRAFCET"),

  lesson("axis-3", 1, "microcontroller", "الميكرو مراقب", "Microcontrôleur"),
  lesson("axis-3", 2, "pic16f84-programming", "برمجة الميكرو مراقب PIC16F84", "PIC16F84"),

  lesson("axis-4", 1, "power-amplifiers", "مضخمات الاستطاعة", "Amplificateurs de puissance"),

  lesson("axis-6", 1, "power-supply", "وظيفة التغذية ووظيفة تحويل الطاقة", "Fonction alimentation"),
  lesson("axis-6", 2, "single-phase-transformer", "المحول أحادي الطور", "Transformateur monophasé"),

  lesson("axis-7", 1, "alternating-current", "التيار المتناوب", "Courant alternatif"),
  lesson("axis-7", 2, "three-phase-current", "التيار المتناوب ثلاثي الطور", "Courant alternatif triphasé"),

  lesson("axis-8", 1, "electric-motor", "المحرك", "Moteur"),
];
