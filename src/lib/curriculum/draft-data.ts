import type { Axis, CurriculumVersion, Lesson } from "./types";

// المنهج حسب المخطط الزمني الرسمي لتنفيذ التدرجات 2026/2027
// (التكنولوجيا — هندسة كهربائية، الثالثة ثانوي تقني رياضي). انظر docs/curriculum.md.
// درس واحد لكل حصة (رقم الحصة = session). ستُنقل البيانات إلى Firestore وتُدار من لوحة الإدارة لاحقًا.

export const DRAFT_VERSION: CurriculumVersion = {
  id: "plan-2026-2027",
  title: "المخطط الزمني لتنفيذ التدرجات 2026/2027",
  schoolYear: "السنة الثالثة ثانوي",
  stream: "تقني رياضي — هندسة كهربائية",
  status: "published",
  provisional: false,
  sourceNote: "المخطط الزمني الرسمي لتنفيذ التدرجات، مادة التكنولوجيا — هندسة كهربائية، السنة الدراسية 2026/2027.",
};

const v = DRAFT_VERSION.id;

export const DRAFT_AXES: Axis[] = [
  { id: "axis-1", versionId: v, slug: "sequential-logic", order: 1, title: "المنطق التعاقبي", period: "أكتوبر", hours: 28 },
  { id: "axis-2", versionId: v, slug: "control-automation", order: 2, title: "وظيفة التحكم", period: "نوفمبر – جانفي", hours: 38 },
  { id: "axis-3", versionId: v, slug: "microcontrollers", order: 3, title: "الدارات المنطقية المبرمجة على شكل دارات مندمجة", period: "جانفي", hours: 12 },
  { id: "axis-4", versionId: v, slug: "energy-conversion", order: 4, title: "تحويل الطاقة الكهربائية", period: "جانفي – فيفري", hours: 14 },
  { id: "axis-5", versionId: v, slug: "three-phase-ac", order: 5, title: "التيار المتناوب ثلاثي الأطوار", period: "فيفري", hours: 12 },
  { id: "axis-6", versionId: v, slug: "power-motors", order: 6, title: "وظيفة الاستطاعة", period: "فيفري – أفريل", hours: 24 },
  { id: "axis-7", versionId: v, slug: "power-amplification", order: 7, title: "وظيفة تضخيم الاستطاعة", period: "أفريل", hours: 12 },
  { id: "axis-8", versionId: v, slug: "signal-acquisition", order: 8, title: "اكتساب وتحويل المعلومات", period: "أفريل – ماي", hours: 12 },
  { id: "axis-9", versionId: v, slug: "projects", order: 9, title: "وضعيات إدماجية: إنجاز المشاريع", period: "ماي", hours: 8 },
];

// كل محور: أقسام (التعلمات)، وفي كل قسم حصص [رقم الحصة، slug، العنوان، المصطلح الفرنسي، الحجم الساعي].
type SessionRow = [session: number, slug: string, title: string, french?: string, hours?: number];
type SectionRows = [section: string, sessions: SessionRow[]];

const OUTLINE: Record<string, SectionRows[]> = {
  "axis-1": [
    ["وظيفة الذاكرة", [
      [1, "memory-electrical", "تجسيد الذاكرة في التكنولوجيا الكهربائية", "Fonction mémoire"],
      [2, "memory-electronic", "تجسيد الذاكرة في التكنولوجيا الإلكترونية، جدول الحقيقة والمعادلات المنطقية", "Table de vérité"],
    ]],
    ["القلابات", [
      [3, "rs-latch", "أولوية مدخل — تطبيق: القلاب RS", "Bascule RS"],
      [4, "synchronous-flipflops", "القلابات التزامنية T و RS، القلابات D و JK", "Bascules synchrones"],
    ]],
    ["الدارة المندمجة NE555", [
      [5, "ne555", "الدارة المندمجة NE555", "Circuit intégré NE555"],
    ]],
    ["الساعة (التوقيتية)", [
      [6, "ne555-clock", "الساعة (التوقيتية) بالدارة NE555", "Horloge NE555"],
      [7, "logic-gate-clock", "الساعة (التوقيتية) بالبوابات المنطقية", "Horloge à portes logiques"],
    ]],
    ["السجلات", [
      [8, "registers-d", "السجلات بالقلابات D", "Registres"],
      [9, "register-74198", "السجلات بالدارة 74198", "Registre 74198"],
    ]],
    ["العدادات اللاتزامنية", [
      [10, "async-counter-jk", "العدادات اللاتزامنية بدورة كاملة وبدورة ناقصة بالقلابات JK", "Compteur asynchrone"],
      [11, "counter-7490", "العدادات اللاتزامنية بالدارة 7490", "Compteur 7490"],
    ]],
    ["المؤجلات", [
      [12, "timer-rc", "مؤجلة بالخلية RC", "Temporisateur RC"],
      [13, "timer-counters", "مؤجلة بالعدادات", "Temporisation par comptage"],
      [14, "timer-ne555", "مؤجلة بالدارة NE555", "Temporisateur NE555"],
    ]],
  ],
  "axis-2": [
    ["المتمن GRAFCET", [
      [15, "grafcet-basics", "العناصر البيانية القاعدية للمتمن — قواعد التطور", "GRAFCET"],
      [16, "grafcet-single-sequence", "البنيات البيانية القاعدية: التعاقب الوحيد، تشغيل دورة بدورة / آلي", "Séquence unique"],
      [17, "grafcet-alternative", "البنية المتناوبة المتباعدة والمتقاربة، قفز المراحل وإعادة المراحل، معادلات التنشيط والتخميل", "Divergence en OU"],
      [18, "grafcet-simultaneous", "البنية المتزامنة المتباعدة والمتقاربة، معادلات التنشيط والتخميل", "Divergence en ET"],
      [19, "point-of-view", "مفهوم وجهة النظر", "Point de vue"],
    ]],
    ["دليل دراسة أساليب العمل والتوقف GEMMA", [
      [20, "gemma-structure", "البنية البيانية لأداة GEMMA، قسم التحكم دون تغذية / تحت التغذية", "GEMMA"],
      [21, "gemma-modes", "كيفيات التشغيل، التوقف والخلل", "Modes de marche et d'arrêt"],
      [22, "gemma-application", "استغلال وثيقة GEMMA وفق دفتر شروط النظام", "Exploitation du GEMMA"],
    ]],
    ["التجزئة الوظيفية ومتمن متعدد الأشغولات", [
      [23, "task-grafcets", "مفهوم الأشغولة — متمن الأشغولة، متمن تنسيق الأشغولات أو الإنتاج العادي GPN", "GRAFCET de tâches"],
      [24, "hierarchical-grafcets", "متمن القيادة والتهيئة — متمن الأمن — تدرج المتمنات", "Hiérarchisation des GRAFCET"],
    ]],
    ["تجسيد المتمن في التكنولوجيا المربوطة", [
      [25, "electric-sequencer-single", "مقياس المرحلة الكهربائي (المرحل ثنائي الاستقرار)، المعقب الكهربائي: التعاقب الوحيد", "Séquenceur électrique"],
      [26, "electric-sequencer-choice", "المعقب الكهربائي في التعاقبات الآنية وفي اختيار التعاقب", "Séquences simultanées"],
      [27, "wired-grafcet", "تجسيد المتمن في التكنولوجيا المربوطة", "Logique câblée"],
      [28, "pneumatic-sequencer-single", "مقياس المرحلة الهوائي، المعقب الهوائي: التعاقب الوحيد", "Séquenceur pneumatique"],
      [29, "pneumatic-sequencer-choice", "المعقب الهوائي في التعاقبات الآنية وفي اختيار التعاقب", "Séquenceur pneumatique"],
    ]],
    ["تجسيد المتمن بالتكنولوجيا المبرمجة باستعمال API", [
      [30, "plc-ladder", "لغة الملامس Ladder — لغة الغرافسات، تقديم المبرمج الآلي الصناعي والبرمجية", "Langage Ladder"],
      [31, "plc-single-sequence", "برمجة متمن ذي تعاقب وحيد بمبدلة نمط التشغيل آلي / دورة بدورة", "Programmation API"],
      [32, "plc-function-blocks", "البرمجة باستغلال الكتل الوظيفية الداخلية للمبرمج الآلي", "Blocs fonctions internes"],
      [33, "plc-simultaneous", "برمجة متمن ذي تعاقبات آنية", "Séquences simultanées"],
    ]],
  ],
  "axis-3": [
    ["دراسة الميكرومراقب PIC16F84A", [
      [34, "pic-architecture", "الهيكلة القاعدية للميكرومراقب", "Microcontrôleur PIC16F84A"],
      [35, "pic-memory", "تنظيم ذاكرة الميكرومراقب", "Organisation mémoire"],
      [36, "pic-registers", "أهم السجلات الأساسية", "Registres"],
      [37, "pic-assembly", "لغة المجمع للميكرومراقب وهيكلة برنامج بلغة المجمع", "Langage assembleur"],
      [38, "pic-init-delay", "كتابة برنامج للتهيئة (برمجة المداخل والمخارج) وبرنامج فرعي للتأجيل", "Initialisation et temporisation"],
      [39, "pic-lamp-button", "برنامج رئيسي للتحكم في مصباح بزر ضاغط", "Programme principal"],
    ]],
  ],
  "axis-4": [
    ["المحول أحادي الطور", [
      [40, "transformer-principle", "مبدأ التشغيل", "Transformateur monophasé"],
      [41, "transformer-tests", "مختلف الاختبارات", "Essais du transformateur", 4],
      [42, "transformer-efficiency", "العلاقة المقربة لهبوط التوتر، حصيلة الاستطاعات والمردود", "Chute de tension et rendement"],
    ]],
    ["الترستور والتقويم المتحكم", [
      [43, "thyristor", "الترستور: الخاصية ومبدأ التشغيل", "Thyristor"],
      [44, "controlled-rectifiers", "التقويم المتحكم أحادي الطور أحادي النوبة وثنائي النوبة بجسر مختلط", "Redressement commandé"],
      [45, "rectified-values", "حساب المقادير المميزة للإشارة المقومة في حالة حمولة R", "Valeurs caractéristiques"],
    ]],
  ],
  "axis-5": [
    ["النظام ثلاثي الأطوار المتزن وتغذية حمولة متزنة", [
      [46, "three-phase-production", "إنتاج التيار المتناوب ثلاثي الأطوار والتمثيل البياني للتوترات", "Système triphasé"],
      [47, "fresnel", "تمثيل فرينل للتوترات البسيطة والمركبة", "Diagramme de Fresnel"],
      [48, "star-coupling", "الإقران النجمي", "Couplage étoile"],
      [49, "delta-coupling", "الإقران المثلثي", "Couplage triangle"],
    ]],
    ["الاستطاعة في ثلاثي الأطوار", [
      [50, "three-phase-power", "الاستطاعة الظاهرية — الاستطاعة الفعالة — الاستطاعة الارتكاسية", "Puissances"],
      [51, "two-wattmeter", "قياس الاستطاعة بطريقة الواطمترين، تحسين معامل الاستطاعة", "Méthode des deux wattmètres"],
    ]],
  ],
  "axis-6": [
    ["المحرك اللاتزامني ثلاثي الأطوار", [
      [52, "rotating-field", "الحقل المغناطيسي الدوار", "Champ tournant"],
      [53, "async-motor-principle", "التكوين ومبدأ التشغيل", "Moteur asynchrone triphasé"],
      [54, "slip-power", "السرعات والانزلاق — الاستطاعات", "Glissement et puissances"],
      [55, "torque-efficiency", "المزدوجات والمردود", "Couples et rendement"],
      [56, "motor-supply-line", "بنية خط التغذية لمحرك لاتزامني", "Ligne d'alimentation"],
      [57, "direct-start", "الإقلاع المباشر في اتجاهين للدوران — دارتا التحكم والاستطاعة", "Démarrage direct deux sens"],
      [58, "star-delta-start", "الإقلاع النجمي المثلثي — دارتا الاستطاعة والتحكم", "Démarrage étoile-triangle"],
    ]],
    ["المحرك خطوة — خطوة", [
      [59, "stepper-types", "مختلف أنواع المحركات خطوة — خطوة", "Moteur pas à pas"],
      [60, "stepper-permanent-magnet", "مبدأ التشغيل للمحرك ذي المغناطيس الدائم", "Aimant permanent"],
      [61, "stepper-shift-register", "دارة التحكم في المحرك ذي المغناطيس الدائم باستعمال سجلات الإزاحة", "Commande par registres"],
      [62, "stepper-saa1027", "دارة التحكم في المحرك ذي المغناطيس الدائم بالدارة المندمجة SAA1027", "SAA1027"],
      [63, "stepper-reluctance", "مبدأ التشغيل للمحرك ذي المقاومة المغناطيسية المتغيرة", "Réluctance variable"],
    ]],
  ],
  "axis-7": [
    ["تضخيم الاستطاعة", [
      [64, "power-amplification-principle", "مبدأ تضخيم الاستطاعة", "Amplification de puissance"],
      [65, "class-b", "التضخيم صنف B (إشارة تماثلية)", "Amplification classe B", 4],
      [66, "mosfet", "مبدأ تشغيل المقحل MOSFET ذي القناة N", "MOSFET à enrichissement canal N"],
      [67, "darlington", "تضخيم التيار: التركيب Darlington", "Montage Darlington"],
      [68, "triac", "مبدأ تشغيل الترياك والترياك الضوئي", "Triac et optotriac"],
    ]],
  ],
  "axis-8": [
    ["مبدأ سلسلة اكتساب المعلومات", [
      [69, "acquisition-chain", "الكشف — التحويل — التكييف — التوصيل", "Chaîne d'acquisition"],
      [70, "proximity-sensors", "ملتقطات الجوار الذاتية والسعوية", "Détecteurs de proximité"],
    ]],
    ["التحويل الرقمي التماثلي", [
      [71, "dac0800", "دراسة الدارة المندمجة DAC0800", "Convertisseur N/A"],
      [72, "dac-opamp", "تطبيق: إنجاز مبدل رقمي تماثلي بمضخم عملي", "CNA à amplificateur opérationnel"],
    ]],
    ["التحويل التماثلي الرقمي", [
      [73, "adc0804", "دراسة الدارة المندمجة ADC0804", "Convertisseur A/N"],
      [74, "adc-application", "تطبيق: إنجاز تركيب يحول إشارة تماثلية (توتر) إلى إشارة ثنائية", "Application CAN"],
    ]],
  ],
  "axis-9": [
    ["إنجاز المشاريع", [
      [75, "project-planning", "اختيار مشروع وتحديد مراحل الإنجاز وتصاميم التركيبات، وتقديم برمجية محاكاة التشغيل", "Projet"],
      [76, "project-pcb", "التمرن على برمجية إنجاز الدارة المطبوعة، تصميمها وطبعها", "Circuit imprimé"],
      [77, "project-realization", "غرس وتلحيم العناصر، التعليب، القياسات والتجارب، الدفتر التقني", "Réalisation", 4],
    ]],
  ],
};

// دروس تمهيدية (قرار صاحب المنصة 2026-10-29): تُعرض قبل حصص المحور، وليست من المخطط الرسمي.
type IntroRow = [slug: string, title: string, french?: string];
const INTRO: Record<string, IntroRow[]> = {
  "axis-1": [["automated-system-structure", "بنية النظام الآلي وسلاسل الوظائف", "Système automatisé"]],
};
export const INTRO_SECTION = "درس تمهيدي";

export const DRAFT_LESSONS: Lesson[] = Object.entries(OUTLINE).flatMap(([axisId, sections]) => {
  let order = 0;
  const intro: Lesson[] = (INTRO[axisId] ?? []).map(([slug, title, frenchTerm]) => ({
    id: `lesson-${slug}`,
    versionId: v,
    axisId,
    slug,
    order: ++order,
    title,
    section: INTRO_SECTION,
    frenchTerm,
    introductory: true,
    status: "draft" as const,
  }));
  return intro.concat(sections.flatMap(([section, rows]) =>
    rows.map(([session, slug, title, frenchTerm, hours = 2]) => ({
      id: `lesson-${slug}`,
      versionId: v,
      axisId,
      slug,
      order: ++order,
      title,
      section,
      session,
      hours,
      frenchTerm,
      status: "draft" as const,
    })),
  ));
});
