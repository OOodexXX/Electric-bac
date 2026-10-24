import type { Circuit } from "../model";
import { buildCircuit } from "./build";

// مكتبة قوالب المختبر (قرار 2026-10-23 في docs/decisions.md).
// كل قالب: دارة جاهزة + شرح قصير + تجارب مقترحة + الدروس المرتبطة (slug الدرس في المنهج).
// الشرح مسودة كتبها المساعد وتحتاج مراجعة أستاذ (status: "draft").
// لاحقًا تنتقل القوالب إلى Firestore وتُدار من لوحة الإدارة؛ الدارة تُحفظ عندها بصيغة JSON.
//
// تذكير بمواضع الأطراف (بوحدات الشبكة، للعنصر في (x,y)):
//   مدخل منطقي / ساعة: المخرج (x+2,y) — مبيّن: المدخل (x-2,y)
//   بوابة بمدخلين: (x-3,y-1) (x-3,y+1) → (x+3,y)
//   قلاب D/T/RS: مدخلان (x-3,y∓1) → Q (x+3,y-1)، Q̄ (x+3,y+1)
//   عداد / سجل: مدخلان (x-3,y∓1) → Q0..Q3 (x+3, y-3/-1/+1/+3)
//   عنصر بطرفين: (x-2,y) و (x+2,y) — مولد: + يسارًا و − يمينًا

export type TemplateCategory = "sequential-logic" | "electricity-basics";

export const TEMPLATE_CATEGORIES: { id: TemplateCategory; label: string }[] = [
  { id: "sequential-logic", label: "المنطق التعاقبي" },
  { id: "electricity-basics", label: "أساسيات الكهرباء" },
];

export type CircuitTemplate = {
  slug: string;
  title: string;
  category: TemplateCategory;
  summary: string;
  explanation: string[];
  tryThis: string[];
  lessonSlugs: string[];
  status: "draft" | "published";
  circuit: Circuit;
};

const T = (t: Omit<CircuitTemplate, "status">): CircuitTemplate => ({ status: "draft", ...t });

export const TEMPLATES: CircuitTemplate[] = [
  // ---------------- المنطق التعاقبي ----------------
  T({
    slug: "logic-gates-truth-table",
    title: "البوابات المنطقية وجدول الحقيقة",
    category: "sequential-logic",
    summary: "مدخلان A و B يغذيان ثلاث بوابات (ET و OU و OU المقصية) في الوقت نفسه.",
    explanation: [
      "كل بوابة تحسب مخرجها من المدخلين فورًا: ET تعطي 1 فقط إذا كان A = 1 و B = 1، و OU تعطي 1 إذا كان أحدهما على الأقل 1، و OU المقصية تعطي 1 إذا اختلف المدخلان.",
      "غيّر A و B لتملأ جدول الحقيقة لكل بوابة: أربع حالات (00، 01، 10، 11).",
    ],
    tryThis: ["املأ جدول الحقيقة للبوابات الثلاث.", "استبدل بوابة ET ببوابة NON-ET وقارن المخرجين."],
    lessonSlugs: ["memory-electronic"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 5, 4, { label: "A" });
      b.add("logic_input", 5, 8, { label: "B" });
      b.add("and_gate", 14, 2, { label: "ET" });
      b.add("or_gate", 14, 6, { label: "OU" });
      b.add("xor_gate", 14, 10, { label: "XOR" });
      b.wire([7, 4], [9, 4]);
      b.wire([9, 1], [9, 9]);
      b.wire([9, 1], [11, 1]);
      b.wire([9, 5], [11, 5]);
      b.wire([9, 9], [11, 9]);
      b.wire([7, 8], [10, 8]);
      b.wire([10, 3], [10, 11]);
      b.wire([10, 3], [11, 3]);
      b.wire([10, 7], [11, 7]);
      b.wire([10, 11], [11, 11]);
      b.add("logic_probe", 19, 2, { label: "S1" });
      b.add("logic_probe", 19, 6, { label: "S2" });
      b.add("logic_probe", 19, 10, { label: "S3" });
    }),
  }),
  T({
    slug: "nor-memory",
    title: "تجسيد الذاكرة ببوابتين NON-OU",
    category: "sequential-logic",
    summary: "بوابتان NON-OU متصالبتان تكوّنان ذاكرة: القلاب RS المبني من البوابات.",
    explanation: [
      "مخرج كل بوابة يعود إلى مدخل البوابة الأخرى (تغذية راجعة)، فتحافظ الدارة على حالتها حتى بعد زوال الأمر: هذه هي وظيفة الذاكرة.",
      "عند التشغيل تكون الحالة مجهولة (؟) لأن الدارة لم تُضبط بعد. S = 1 يضبط Q = 1 (تسجيل)، و R = 1 يمحو Q = 0. عندما يعود S و R إلى 0 تبقى Q على حالها.",
      "الحالة S = R = 1 ممنوعة: المخرجان Q و Q̄ يصبحان 0 معًا.",
    ],
    tryThis: ["اضغط S ثم أعده إلى 0: هل تتغير Q؟", "جرّب S = R = 1 ولاحظ Q و Q̄."],
    lessonSlugs: ["memory-electronic", "rs-latch"],
    circuit: buildCircuit((b) => {
      b.add("nor_gate", 14, 4, { label: "N1" });
      b.add("nor_gate", 14, 10, { label: "N2" });
      b.add("logic_input", 9, 3, { label: "R" });
      b.add("logic_input", 9, 11, { label: "S" });
      b.wire([17, 4], [19, 4], [19, 7], [9, 7], [9, 9], [11, 9]);
      b.wire([17, 10], [20, 10], [20, 6], [10, 6], [10, 5], [11, 5]);
      b.add("logic_probe", 21, 4, { label: "Q" });
      b.add("logic_probe", 22, 10, { label: "Q̄" });
    }),
  }),
  T({
    slug: "rs-latch",
    title: "القلاب RS",
    category: "sequential-logic",
    summary: "القلاب RS كعلبة جاهزة: تسجيل، محو، حفظ، وحالة ممنوعة.",
    explanation: [
      "S (Set) يضع Q في 1، و R (Reset) يضعها في 0، و S = R = 0 يحفظ الحالة السابقة. القلاب هنا يعمل بالمستوى: يستجيب فور تغير المدخلين.",
      "الحالة S = R = 1 ممنوعة. في التطبيقات تُحل بإعطاء الأولوية لأحد المدخلين (أولوية التسجيل أو أولوية المحو).",
    ],
    tryThis: ["املأ جدول تشغيل القلاب RS.", "ارسم المخطط الزمني لـ Q عند تتابع S ثم R."],
    lessonSlugs: ["rs-latch"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 5, { label: "S" });
      b.add("logic_input", 9, 7, { label: "R" });
      b.add("rs_latch", 14, 6, { label: "B1" });
      b.add("logic_probe", 19, 5, { label: "Q" });
      b.add("logic_probe", 19, 7, { label: "Q̄" });
    }),
  }),
  T({
    slug: "d-flipflop",
    title: "القلاب D",
    category: "sequential-logic",
    summary: "القلاب D: Q تنسخ D عند الجبهة الصاعدة للساعة C فقط.",
    explanation: [
      "القلاب D تزامني: لا يتغير مخرجه إلا لحظة صعود الساعة C من 0 إلى 1، فيأخذ Q قيمة D في تلك اللحظة.",
      "إذا تغير D والساعة ثابتة فلا يحدث شيء: هذا ما يجعل القلاب D ذاكرة لبت واحد.",
    ],
    tryThis: ["ضع D = 1 ثم انقر C مرتين (0 ← 1 ← 0).", "غيّر D والساعة C = 1 ثابتة: هل تتغير Q؟"],
    lessonSlugs: ["synchronous-flipflops"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 5, { label: "D" });
      b.add("logic_input", 9, 7, { label: "C" });
      b.add("d_flipflop", 14, 6, { label: "B1" });
      b.add("logic_probe", 19, 5, { label: "Q" });
      b.add("logic_probe", 19, 7, { label: "Q̄" });
    }),
  }),
  T({
    slug: "jk-flipflop",
    title: "القلاب JK",
    category: "sequential-logic",
    summary: "القلاب JK بساعة يدوية: حفظ، وضع في 1، وضع في 0، وعكس الحالة.",
    explanation: [
      "عند كل جبهة صاعدة للساعة C: J = K = 0 حفظ، J = 1 و K = 0 وضع في 1، J = 0 و K = 1 وضع في 0، J = K = 1 عكس الحالة.",
      "الحالة J = K = 1 هي ما يُستعمل في العدادات اللاتزامنية: القلاب يقسم تواتر الساعة على 2.",
    ],
    tryThis: ["جرّب الحالات الأربع لـ J و K.", "ضع J = K = 1 وانقر C عدة مرات."],
    lessonSlugs: ["synchronous-flipflops"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 4, { label: "J" });
      b.add("logic_input", 9, 6, { label: "C" });
      b.add("logic_input", 9, 8, { label: "K" });
      b.add("jk_flipflop", 14, 6, { label: "B1" });
      b.add("logic_probe", 19, 5, { label: "Q" });
      b.add("logic_probe", 19, 7, { label: "Q̄" });
    }),
  }),
  T({
    slug: "t-flipflop-divider",
    title: "القلاب T مقسّم تواتر",
    category: "sequential-logic",
    summary: "قلاب T مدخله T = 1 تغذيه ساعة: تواتر Q نصف تواتر الساعة.",
    explanation: [
      "عند كل جبهة صاعدة للساعة يعكس القلاب T حالته (لأن T = 1)، فيحتاج Q إلى دورتين من الساعة ليكمل دورة واحدة.",
      "انظر المخطط الزمني أسفل اللوحة: دور Q ضعف دور الساعة، أي أن تواتره نصف تواتر الساعة.",
    ],
    tryThis: ["قِس دور Q في المخطط الزمني وقارنه بدور الساعة.", "ضع T = 0: ماذا يحدث لـ Q؟"],
    lessonSlugs: ["synchronous-flipflops", "async-counter-jk"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 5, { label: "T", props: { high: true } });
      b.add("clock", 9, 7, { label: "H", props: { frequency: 1 } });
      b.add("t_flipflop", 14, 6, { label: "B1" });
      b.add("logic_probe", 19, 5, { label: "Q" });
    }),
  }),
  T({
    slug: "ripple-counter-3bit",
    title: "عداد لاتزامني بثلاثة قلابات (دورة كاملة)",
    category: "sequential-logic",
    summary: "ثلاثة قلابات T (تكافئ JK مع J = K = 1) تعد من 0 إلى 7.",
    explanation: [
      "القلاب الأول تغذيه الساعة، وكل قلاب تالٍ يأخذ ساعته من Q̄ القلاب السابق: لذلك يسمى العداد «لاتزامنيًا»، فالقلابات لا تتغير في اللحظة نفسها.",
      "اقرأ العدد ثنائيًا Q3 Q2 Q1 (Q1 هو البت الأقل وزنًا): 000، 001، 010، ... 111 ثم يعود إلى 000. دورة كاملة من 8 حالات.",
      "القلاب T مع T = 1 يكافئ القلاب JK مع J = K = 1.",
    ],
    tryThis: ["تتبع العد بالخطوات (زر «خطوة») وسجّل Q3 Q2 Q1.", "ارسم المخطط الزمني لـ Q1 و Q2 و Q3 وقارنه بالمخطط في كتابك."],
    lessonSlugs: ["async-counter-jk"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 5, 6, { label: "1", props: { high: true } });
      b.add("clock", 7, 11, { label: "H", props: { frequency: 1 } });
      b.add("t_flipflop", 12, 10, { label: "B1" });
      b.add("t_flipflop", 22, 10, { label: "B2" });
      b.add("t_flipflop", 32, 10, { label: "B3" });
      b.wire([7, 6], [29, 6]);
      b.wire([9, 9], [9, 6]);
      b.wire([19, 9], [19, 6]);
      b.wire([29, 9], [29, 6]);
      b.wire([15, 11], [19, 11]);
      b.wire([25, 11], [29, 11]);
      b.add("logic_probe", 17, 9, { label: "Q1" });
      b.add("logic_probe", 27, 9, { label: "Q2" });
      b.add("logic_probe", 37, 9, { label: "Q3" });
    }),
  }),
  T({
    slug: "counter-mod6",
    title: "عداد بدورة ناقصة (من 0 إلى 5)",
    category: "sequential-logic",
    summary: "عداد 4 بت يُصفَّر عند الوصول إلى 6 بواسطة بوابة ET.",
    explanation: [
      "العدد 6 يكتب ثنائيًا 0110، أي Q1 = 1 و Q2 = 1. بوابة ET تكشف هذه الحالة وتغذي مدخل التصفير R.",
      "عندما يصل العداد إلى 6 يُصفَّر فورًا، فلا تظهر الحالة 6 عمليًا: يعد العداد 0، 1، 2، 3، 4، 5 ثم يعود إلى 0. هذه دورة ناقصة بمعامل 6.",
    ],
    tryThis: ["عدّل الدارة لتعد من 0 إلى 4 (ما الحالة التي يجب كشفها؟).", "تابع قيمة N عند كل جبهة."],
    lessonSlugs: ["async-counter-jk", "counter-7490"],
    circuit: buildCircuit((b) => {
      b.add("clock", 9, 7, { label: "H", props: { frequency: 1 } });
      b.add("counter4", 14, 8, { label: "CT" });
      b.add("and_gate", 22, 8, { label: "ET" });
      b.wire([17, 7], [19, 7]);
      b.wire([17, 9], [19, 9]);
      b.wire([25, 8], [27, 8], [27, 14], [9, 14], [9, 9], [11, 9]);
    }),
  }),
  T({
    slug: "counter-decade",
    title: "عداد عشري (مثل الدارة 7490)",
    category: "sequential-logic",
    summary: "عداد 4 بت يعد من 0 إلى 9 ثم يعود إلى 0: يُصفَّر عند 10.",
    explanation: [
      "العدد 10 يكتب ثنائيًا 1010، أي Q1 = 1 و Q3 = 1. بوابة ET تكشفه وتصفّر العداد، فيعد 10 حالات (من 0 إلى 9).",
      "الدارة المندمجة 7490 تعمل على المبدأ نفسه، ومداخل التصفير موجودة بداخلها.",
    ],
    tryThis: ["تحقق أن العداد لا يتجاوز 9.", "لماذا يكفي كشف Q1 و Q3 دون Q0 و Q2؟"],
    lessonSlugs: ["counter-7490"],
    circuit: buildCircuit((b) => {
      b.add("clock", 9, 7, { label: "H", props: { frequency: 2 } });
      b.add("counter4", 14, 8, { label: "CT" });
      b.add("and_gate", 22, 9, { label: "ET" });
      b.wire([17, 7], [18, 7], [18, 8], [19, 8]);
      b.wire([17, 11], [18, 11], [18, 10], [19, 10]);
      b.wire([25, 9], [27, 9], [27, 14], [9, 14], [9, 9], [11, 9]);
    }),
  }),
  T({
    slug: "rc-charge-discharge",
    title: "شحن المكثفة وتفريغها (الخلية RC)",
    category: "sequential-logic",
    summary: "أغلق K1 لتشحن المكثفة عبر R1، ثم افتحه وأغلق K2 لتفرغها عبر R2. راقب المنحنيات أسفل اللوحة.",
    explanation: [
      "عند الشحن لا يقفز توتر المكثفة فورًا: يرتفع تدريجيًا نحو توتر المولد، والشدة تبدأ كبيرة (E / R1) ثم تتناقص نحو الصفر. لاحظ تباطؤ الإلكترونات.",
      "ثابت الزمن τ = R × C: بعد τ يبلغ التوتر حوالي 63 % من E، وبعد 5τ تعتبر المكثفة مشحونة. هنا τ = 10 kΩ × 220 µF = 2.2 s.",
      "عند التفريغ عبر R2 يتناقص التوتر، فيبقى حوالي 37 % منه بعد τ = R2 × C. هذا هو مبدأ المؤجلة بالخلية RC: الزمن يتحدد بقيمتي R و C.",
    ],
    tryThis: [
      "قِس من المنحنى الزمن الذي يبلغ فيه التوتر 63 % من 12 V وقارنه بـ R1 × C.",
      "ضاعف R1: ماذا يحدث لمدة الشحن؟",
      "أبطئ الزمن أو أوقفه مؤقتًا لقراءة القيم بدقة.",
    ],
    lessonSlugs: ["timer-rc"],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 18, 6, { vertical: true, props: { voltage: 12 } });
      b.add("switch", 24, 2, { label: "K1" });
      b.add("resistor", 30, 2, { label: "R1", props: { resistance: 10000 } });
      b.add("capacitor", 34, 6, { vertical: true, label: "C", props: { capacitance: 220e-6 } });
      b.wire([18, 4], [18, 2], [22, 2]);
      b.wire([26, 2], [28, 2]);
      b.wire([32, 2], [34, 2], [34, 4]);
      // الأمبيرمتر يُدار قبل توصيله حتى يدخل التيار من طرفه الأول (قراءة موجبة)، ثم يُرسم السلك السفلي حوله.
      b.add("ammeter", 26, 10, { label: "A1", reversed: true });
      b.wire([34, 8], [34, 10], [28, 10]);
      b.wire([24, 10], [18, 10], [18, 8]);
      b.add("switch", 38, 2, { label: "K2" });
      b.add("resistor", 42, 6, { vertical: true, label: "R2", props: { resistance: 4700 } });
      b.wire([34, 2], [36, 2]);
      b.wire([40, 2], [42, 2], [42, 4]);
      b.wire([42, 8], [42, 10], [34, 10]);
      b.add("voltmeter", 38, 7, { vertical: true, label: "V1" });
      b.wire([34, 4], [38, 4], [38, 5]);
      b.wire([38, 9], [38, 10]);
    }),
  }),
  T({
    slug: "register-d-flipflops",
    title: "سجل إزاحة بأربعة قلابات D",
    category: "sequential-logic",
    summary: "أربعة قلابات D بساعة مشتركة: المعلومة تنتقل خانة عند كل جبهة.",
    explanation: [
      "كل القلابات تأخذ الساعة نفسها، ومدخل كل قلاب هو مخرج القلاب الذي قبله. عند كل جبهة صاعدة تنتقل البتات خانة نحو اليمين، ويدخل البت الجديد من المدخل E.",
      "بعد أربع جبهات تكون البتات الأربع قد دخلت: هذا تحويل تسلسلي ← تفرعي.",
    ],
    tryThis: ["أدخل التتابع 1، 0، 1، 1 (غيّر E قبل كل جبهة) ثم اقرأ Q1..Q4.", "أوقف الساعة مؤقتًا واستعمل زر «خطوة»."],
    lessonSlugs: ["registers-d"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 7, 9, { label: "E", props: { high: true } });
      b.add("clock", 7, 11, { label: "H", props: { frequency: 0.5 } });
      b.add("d_flipflop", 12, 10, { label: "B1" });
      b.add("d_flipflop", 22, 10, { label: "B2" });
      b.add("d_flipflop", 32, 10, { label: "B3" });
      b.add("d_flipflop", 42, 10, { label: "B4" });
      b.wire([15, 9], [19, 9]);
      b.wire([25, 9], [29, 9]);
      b.wire([35, 9], [39, 9]);
      b.wire([9, 11], [9, 14], [39, 14]);
      b.wire([19, 14], [19, 11]);
      b.wire([29, 14], [29, 11]);
      b.wire([39, 14], [39, 11]);
      b.wire([17, 9], [17, 6]);
      b.wire([27, 9], [27, 6]);
      b.wire([37, 9], [37, 6]);
      b.add("logic_probe", 19, 6, { label: "Q1" });
      b.add("logic_probe", 29, 6, { label: "Q2" });
      b.add("logic_probe", 39, 6, { label: "Q3" });
      b.add("logic_probe", 47, 9, { label: "Q4" });
    }),
  }),
  T({
    slug: "shift-register",
    title: "سجل الإزاحة (علبة جاهزة)",
    category: "sequential-logic",
    summary: "سجل إزاحة 4 بت كعلبة واحدة، مثل الدارات المندمجة للسجلات.",
    explanation: [
      "يعمل مثل أربعة قلابات D متتالية: عند كل جبهة صاعدة للساعة يدخل D إلى Q0 وتنزاح البتات Q0 ← Q1 ← Q2 ← Q3.",
      "الدارة المندمجة 74198 سجل أكبر (8 بتات) وفيها أنماط إضافية (إزاحة لليمين ولليسار، تحميل تفرعي).",
    ],
    tryThis: ["أدخل 1 لجبهة واحدة ثم 0: تابع البت وهو ينتقل.", "كم جبهة يلزم لملء السجل بأربعة 1؟"],
    lessonSlugs: ["register-74198"],
    circuit: buildCircuit((b) => {
      b.add("logic_input", 9, 7, { label: "D" });
      b.add("clock", 9, 9, { label: "H", props: { frequency: 0.5 } });
      b.add("shift_register4", 14, 8, { label: "RG" });
      b.add("logic_probe", 19, 5, { label: "Q0" });
      b.add("logic_probe", 19, 7, { label: "Q1" });
      b.add("logic_probe", 19, 9, { label: "Q2" });
      b.add("logic_probe", 19, 11, { label: "Q3" });
    }),
  }),

  // ---------------- أساسيات الكهرباء ----------------
  T({
    slug: "ohms-law",
    title: "قانون أوم",
    category: "electricity-basics",
    summary: "مولد ومقاومة، مع أمبيرمتر على التسلسل وفولطمتر على التفرع.",
    explanation: [
      "الأمبيرمتر يقيس شدة التيار ويوصل على التسلسل، والفولطمتر يقيس التوتر ويوصل على التفرع.",
      "قانون أوم: U = R × I. مع 12 V و 1 kΩ تكون الشدة 12 mA.",
    ],
    tryThis: ["ضاعف المقاومة: ماذا يحدث للشدة ولسرعة الإلكترونات؟", "غيّر جهد المولد وتحقق من U = R × I."],
    lessonSlugs: [],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 8, 4, { props: { voltage: 12 } });
      b.add("resistor", 8, 10, { props: { resistance: 1000 } });
      b.wire([6, 4], [6, 10]);
      b.wire([10, 4], [10, 10]);
      b.add("ammeter", 6, 7, { vertical: true });
      b.add("voltmeter", 8, 13);
      b.wire([6, 10], [6, 13]);
      b.wire([10, 10], [10, 13]);
    }),
  }),
  T({
    slug: "voltage-divider",
    title: "مجزئ التوتر",
    category: "electricity-basics",
    summary: "مقاومتان على التسلسل تقسمان توتر المولد حسب قيمتيهما.",
    explanation: [
      "التيار نفسه يمر في المقاومتين، فيتوزع التوتر بنسبة المقاومتين: U2 = E × R2 / (R1 + R2).",
      "مع 1 kΩ و 2 kΩ على 12 V نجد 4 V و 8 V، ومجموعهما 12 V (قانون الحلقات).",
    ],
    tryThis: ["اجعل R1 = R2: كم يقرأ كل فولطمتر؟", "تحقق أن مجموع التوترين يساوي توتر المولد دائمًا."],
    lessonSlugs: [],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 10, 4, { props: { voltage: 12 } });
      b.add("resistor", 6, 10, { props: { resistance: 1000 } });
      b.add("resistor", 14, 10, { props: { resistance: 2000 } });
      b.wire([8, 4], [4, 4], [4, 10]);
      b.wire([8, 10], [12, 10]);
      b.wire([16, 10], [16, 4], [12, 4]);
      b.add("voltmeter", 6, 13);
      b.add("voltmeter", 14, 13);
      b.wire([4, 10], [4, 13]);
      b.wire([8, 10], [8, 13]);
      b.wire([12, 10], [12, 13]);
      b.wire([16, 10], [16, 13]);
    }),
  }),
  T({
    slug: "lamps-series-parallel",
    title: "مصابيح على التسلسل وعلى التفرع",
    category: "electricity-basics",
    summary: "دارتان متجاورتان بالمولد نفسه: مصباحان على التسلسل، ومصباحان على التفرع.",
    explanation: [
      "على التسلسل: يمر التيار نفسه في المصباحين ويتقاسمان التوتر، فيضيئان بضعف أقل.",
      "على التفرع: كل مصباح يأخذ توتر المولد كاملًا، فيضيء إضاءته العادية، والمولد يعطي تيارًا أكبر.",
    ],
    tryThis: ["قارن إضاءة المصابيح الأربعة.", "انقر على المولدين وقارن الشدة التي يعطيها كل منهما."],
    lessonSlugs: [],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 8, 4, { props: { voltage: 12 } });
      b.wire([6, 4], [4, 4], [4, 10]);
      b.add("lamp", 6, 10);
      b.add("lamp", 10, 10);
      b.wire([12, 10], [12, 4], [10, 4]);
      b.add("dc_source", 24, 4, { props: { voltage: 12 } });
      b.add("lamp", 24, 8);
      b.add("lamp", 24, 12);
      b.wire([22, 4], [22, 12]);
      b.wire([26, 4], [26, 12]);
    }),
  }),
  T({
    slug: "open-switch",
    title: "القاطعة المفتوحة والمغلقة",
    category: "electricity-basics",
    summary: "فولطمتر بين طرفي قاطعة: ماذا يقيس وهي مفتوحة؟ وهي مغلقة؟",
    explanation: [
      "القاطعة المفتوحة تقطع التيار (I = 0)، لكن التوتر بين طرفيها يساوي توتر المولد كله.",
      "القاطعة المغلقة تتصرف كسلك: يمر التيار، والتوتر بين طرفيها صفر.",
    ],
    tryThis: ["انقر على القاطعة أثناء التشغيل لفتحها وغلقها.", "لماذا لا يمر تيار في المقاومة والقاطعة مفتوحة رغم أن الفولطمتر يقرأ 12 V؟"],
    lessonSlugs: [],
    circuit: buildCircuit((b) => {
      b.add("dc_source", 10, 4, { props: { voltage: 12 } });
      b.add("resistor", 6, 10, { props: { resistance: 1000 } });
      b.add("switch", 14, 10);
      b.wire([8, 4], [4, 4], [4, 10]);
      b.wire([8, 10], [12, 10]);
      b.wire([16, 10], [16, 4], [12, 4]);
      b.add("voltmeter", 14, 14);
      b.wire([12, 10], [12, 14]);
      b.wire([16, 10], [16, 14]);
    }),
  }),
];

export function getTemplate(slug: string): CircuitTemplate | undefined {
  return TEMPLATES.find((t) => t.slug === slug);
}

export function templatesForLesson(lessonSlug: string): CircuitTemplate[] {
  return TEMPLATES.filter((t) => t.lessonSlugs.includes(lessonSlug));
}

export const templateHref = (slug: string) => `/lab?template=${encodeURIComponent(slug)}`;
