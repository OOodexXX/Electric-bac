import type { Axis, CurriculumVersion, Lesson } from "./types";

// بيانات المنهج مبنية على التوزيع السنوي لمنهاج التكنولوجيا — السنة الثالثة هندسة كهربائية
// (docs/document.pdf، من موقع dzexams، أوت 2023). انظر docs/curriculum.md.
// ما زالت «مؤقتة» حتى يتأكد صاحب المشروع أنه التوزيع المعتمد للسنة الحالية.
// ستُنقل إلى Firestore وتُدار من لوحة الإدارة لاحقًا.

export const DRAFT_VERSION: CurriculumVersion = {
  id: "dist-2023",
  title: "التوزيع السنوي لمنهاج التكنولوجيا",
  schoolYear: "السنة الثالثة ثانوي",
  stream: "تقني رياضي — هندسة كهربائية",
  status: "draft",
  provisional: true,
  sourceNote:
    "المحاور والدروس مأخوذة من التوزيع السنوي لمنهاج التكنولوجيا (ملف منشور على موقع dzexams، أوت 2023). يجب التأكد أنه التوزيع المعتمد للسنة الدراسية الحالية.",
};

const v = DRAFT_VERSION.id;

export const DRAFT_AXES: Axis[] = [
  { id: "axis-1", versionId: v, slug: "sequential-logic", order: 1, title: "المنطق التعاقبي — وظيفة الذاكرة", period: "سبتمبر – أكتوبر" },
  { id: "axis-2", versionId: v, slug: "control-automation", order: 2, title: "وظيفة التحكم", period: "نوفمبر – ديسمبر" },
  { id: "axis-3", versionId: v, slug: "microcontrollers", order: 3, title: "الدارات المنطقية المبرمجة: الميكرومراقب", period: "ديسمبر – جانفي" },
  { id: "axis-4", versionId: v, slug: "energy-conversion", order: 4, title: "تحويل الطاقة الكهربائية", period: "جانفي" },
  { id: "axis-5", versionId: v, slug: "controlled-rectification", order: 5, title: "التقويم المتحكم", period: "جانفي – فيفري" },
  { id: "axis-6", versionId: v, slug: "three-phase-ac", order: 6, title: "التيار المتناوب ثلاثي الطور", period: "فيفري" },
  { id: "axis-7", versionId: v, slug: "power-motors", order: 7, title: "وظيفة الاستطاعة: المحركات", period: "فيفري – مارس" },
  { id: "axis-8", versionId: v, slug: "power-amplification", order: 8, title: "وظيفة تضخيم الاستطاعة", period: "أفريل" },
  { id: "axis-9", versionId: v, slug: "signal-acquisition", order: 9, title: "اكتساب المعلومات وتحويل الإشارات", period: "أفريل" },
  { id: "axis-10", versionId: v, slug: "projects", order: 10, title: "إنجاز المشاريع (وضعيات إدماجية)", period: "ماي" },
];

// كل محور: أقسام، وفي كل قسم دروس [slug، العنوان، المصطلح الفرنسي].
type LessonRow = [slug: string, title: string, french?: string];
type SectionRows = [section: string, lessons: LessonRow[]];

const OUTLINE: Record<string, SectionRows[]> = {
  "axis-1": [
    ["وظيفة الذاكرة", [
      ["memory-electrical", "تجسيد الذاكرة في التكنولوجيا الكهربائية", "Fonction mémoire"],
      ["memory-electronic", "تجسيد الذاكرة في التكنولوجيا الإلكترونية"],
      ["rs-latch", "القلاب RS: جدول الحقيقة، المعادلات المنطقية وأولوية مدخل", "Bascule RS"],
    ]],
    ["القلابات التزامنية", [
      ["rsh-t-flipflops", "القلابات التزامنية RSH و T", "Bascules synchrones"],
      ["d-jk-flipflops", "القلابات D و JK", "Bascules D et JK"],
    ]],
    ["الدارة المندمجة NE555 والساعة", [
      ["ne555-clock", "الساعة (التوقيتية) بالدارة المندمجة NE555", "Horloge NE555"],
      ["logic-gate-clock", "الساعة (التوقيتية) بالبوابات المنطقية", "Horloge à portes logiques"],
    ]],
    ["السجلات", [
      ["registers-d", "السجلات بالقلابات D", "Registres"],
      ["registers-ic", "السجلات بالدارة المندمجة", "Registre intégré"],
    ]],
    ["العدادات اللاتزامنية", [
      ["async-counter-jk", "العداد اللاتزامني بالقلابات JK بدورة كاملة وناقصة", "Compteur asynchrone"],
      ["async-counter-ic", "العداد اللاتزامني بالدارة المندمجة", "Compteur intégré"],
    ]],
    ["المؤجلات", [
      ["timer-rc", "المؤجلات بالخلية RC", "Temporisateur RC"],
      ["timer-counters", "المؤجلات بالعدادات", "Temporisation par comptage"],
      ["timer-ne555", "المؤجلات بالدارة المندمجة NE555", "Temporisateur NE555"],
    ]],
  ],
  "axis-2": [
    ["المتمن", [
      ["grafcet-basics", "العناصر البيانية القاعدية للمتمن وقواعد التطور", "GRAFCET"],
      ["grafcet-single-sequence", "التعاقب الوحيد: تشغيل دورة بدورة / آلي", "Séquence unique"],
      ["grafcet-alternative", "البنية المتناوبة (التباعد والتقارب)، قفز المراحل وإعادة التعاقب", "Divergence en OU"],
      ["grafcet-simultaneous", "البنية المتزامنة (التباعد والتقارب)", "Divergence en ET"],
      ["grafcet-equations", "كتابة معادلات تنشيط وتخميل المراحل", "Équations d'activation"],
    ]],
    ["دليل أساليب التشغيل والتوقف GEMMA", [
      ["point-of-view", "مفهوم وجهة النظر", "Point de vue"],
      ["gemma-structure", "دليل GEMMA وبنيته البيانية: كيفيات التشغيل والتوقيف والخلل", "GEMMA"],
      ["gemma-application", "استغلال وثيقة GEMMA وفق دفتر شروط نظام آلي", "Exploitation du GEMMA"],
    ]],
    ["المتمنات متعددة الأشغولات", [
      ["task-decomposition", "التجزئة الوظيفية ومفهوم الأشغولة", "Tâches"],
      ["hierarchical-grafcets", "الهيكلة المتدرجة: متمن الإنتاج العادي، متمن القيادة والتهيئة، متمن الأمن", "GRAFCET hiérarchisés"],
    ]],
    ["تجسيد المتمن في التكنولوجيا المربوطة", [
      ["electric-sequencer", "المعقب الكهربائي: التعاقب الوحيد، التعاقبات الآنية واختيار التعاقب", "Séquenceur électrique"],
      ["pneumatic-sequencer", "المعقب الهوائي: التعاقب الوحيد، التعاقبات الآنية واختيار التعاقب", "Séquenceur pneumatique"],
    ]],
    ["المبرمج الآلي الصناعي", [
      ["plc-intro", "تقديم المبرمج الآلي الصناعي والبرمجية، ولغة GRAFCET", "API"],
      ["plc-programming", "برمجة متمن ذي تعاقب وحيد وتعاقبات آنية", "Programmation API"],
    ]],
  ],
  "axis-3": [
    ["الميكرومراقب PIC16F84A", [
      ["pic-architecture", "الهيكلة القاعدية للميكرومراقب", "Microcontrôleur PIC16F84A"],
      ["pic-memory-registers", "تنظيم ذاكرة الميكرومراقب وأهم السجلات", "Organisation mémoire"],
      ["pic-assembly", "لغة المجمع وهيكلة البرنامج", "Langage assembleur"],
      ["pic-init", "برنامج التهيئة: برمجة المداخل والمخارج", "Initialisation des ports"],
      ["pic-delay", "برنامج فرعي للتأجيل", "Sous-programme de temporisation"],
      ["pic-lamp-button", "برنامج رئيسي: التحكم في مصباح بزر ضاغط", "Programme principal"],
    ]],
  ],
  "axis-4": [
    ["المحول أحادي الطور", [
      ["transformer-principle", "مبدأ التشغيل", "Transformateur monophasé"],
      ["transformer-tests", "مختلف الاختبارات", "Essais du transformateur"],
      ["transformer-voltage-drop", "الممانعات المحولة والعلاقة المقربة لهبوط التوتر", "Chute de tension"],
      ["transformer-efficiency", "حصيلة الاستطاعات والمردود", "Rendement"],
    ]],
  ],
  "axis-5": [
    ["الثايرستور والتقويم المتحكم", [
      ["thyristor", "الثايرستور: الخاصية ومبدأ التشغيل", "Thyristor"],
      ["half-wave-controlled", "التقويم المتحكم أحادي الطور أحادي النوبة", "Redressement commandé simple alternance"],
      ["mixed-bridge", "التقويم المتحكم أحادي الطور ثنائي النوبة بجسر مختلط", "Pont mixte"],
      ["rectified-values", "حساب المقادير المميزة للإشارة المقومة في حالة حمولة R", "Valeurs caractéristiques"],
    ]],
  ],
  "axis-6": [
    ["النظام ثلاثي الطور المتزن", [
      ["three-phase-production", "إنتاج التيار المتناوب ثلاثي الطور والتمثيل البياني للتوترات", "Système triphasé"],
      ["fresnel", "تمثيل فرينل للتوترات البسيطة والمركبة", "Diagramme de Fresnel"],
    ]],
    ["تغذية حمولة متزنة", [
      ["star-coupling", "الإقران النجمي", "Couplage étoile"],
      ["delta-coupling", "الإقران المثلثي", "Couplage triangle"],
    ]],
    ["الاستطاعة في ثلاثي الطور", [
      ["three-phase-power", "الاستطاعات الظاهرية والفعالة والارتكاسية", "Puissances"],
      ["two-wattmeter", "قياس الاستطاعة بطريقة الواطمترين", "Méthode des deux wattmètres"],
      ["power-factor", "تحسين معامل الاستطاعة", "Facteur de puissance"],
    ]],
  ],
  "axis-7": [
    ["المحرك اللاتزامني ثلاثي الطور", [
      ["rotating-field", "الحقل المغناطيسي الدوار", "Champ tournant"],
      ["async-motor-principle", "التكوين ومبدأ التشغيل", "Moteur asynchrone triphasé"],
      ["slip", "السرعات والانزلاق", "Glissement"],
      ["async-motor-power", "الاستطاعات والمزدوجات والمردود", "Bilan des puissances"],
      ["direct-start", "الإقلاع المباشر في اتجاهين للدوران: دارتا الاستطاعة والتحكم", "Démarrage direct deux sens"],
    ]],
    ["المحرك خطوة/خطوة", [
      ["stepper-permanent-magnet", "الأنواع ومبدأ التشغيل: المحرك ذو المغناطيس الدائم", "Moteur pas à pas"],
      ["stepper-control", "دارة التحكم بسجلات الإزاحة وبالدارة المندمجة SAA1027", "Commande SAA1027"],
      ["stepper-reluctance", "المحرك ذو المقاومة المغناطيسية المتغيرة", "Réluctance variable"],
    ]],
  ],
  "axis-8": [
    ["تضخيم الاستطاعة", [
      ["class-b", "مبدأ تضخيم الاستطاعة والتضخيم صنف B", "Amplification classe B"],
      ["mosfet", "مبدأ تشغيل المقحل MOSFET ذي القناة N", "MOSFET à enrichissement"],
      ["darlington", "تضخيم التيار: تركيب Darlington", "Montage Darlington"],
      ["triac", "مبدأ تشغيل الترياك والترياك الضوئي", "Triac et optotriac"],
    ]],
  ],
  "axis-9": [
    ["الملتقطات", [
      ["proximity-sensors", "الكشف، التحويل، التكييف، التوصيل: ملتقطات الجوار الحثية والسعوية", "Détecteurs de proximité"],
    ]],
    ["تحويل الإشارات", [
      ["dac", "التحويل الرقمي التماثلي", "Conversion numérique-analogique"],
      ["adc", "التحويل التماثلي الرقمي: دراسة الدارة المندمجة ADC0804", "Conversion analogique-numérique"],
    ]],
  ],
  "axis-10": [
    ["المشاريع", [
      ["project-simulation", "اختيار المشروع ومحاكاة تشغيل التركيب ببرمجية", "Simulation"],
      ["project-pcb", "تصميم الدارة المطبوعة وإنجازها", "Circuit imprimé"],
      ["project-realization", "غرس العناصر وتلحيمها، التعليب، القياسات والدفتر التقني", "Réalisation"],
    ]],
  ],
};

export const DRAFT_LESSONS: Lesson[] = Object.entries(OUTLINE).flatMap(([axisId, sections]) => {
  let order = 0;
  return sections.flatMap(([section, rows]) =>
    rows.map(([slug, title, frenchTerm]) => ({
      id: `lesson-${slug}`,
      versionId: v,
      axisId,
      slug,
      order: ++order,
      title,
      section,
      frenchTerm,
      status: "draft" as const,
    })),
  );
});
