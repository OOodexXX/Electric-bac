// قائمة عناصر المختبر حسب منهاج السنة الثالثة (انظر docs/decisions.md).
// الإحداثيات بوحدات الشبكة (خلية الشبكة = GRID بكسل)، والأصل (0,0) هو مركز العنصر.

export const GRID = 20;

export type Terminal = { name: string; x: number; y: number };

// حدود الخاصية العددية: min شامل (القيمة ≥ min)، إلا إذا كان minExclusive (القيمة > min)، و max بالقاعدة
// نفسها. بلا min: أي قيمة محددة، والسالبة لها معنى (توتر المولد المستمر). لوحة الخصائص وقراءة الملفات
// والمحرك تطبق هذه الحدود نفسها (props.ts)، والحدود تتبع ما يدعمه النموذج وتختبره اختباراته.
export type NumberPropDef = {
  key: string;
  label: string;
  type: "number";
  unit: string;
  default: number;
  min?: number;
  minExclusive?: boolean;
  max?: number;
  maxExclusive?: boolean;
  // جملة قصيرة تحت الحقل، لقيمة لها معنى خاص (مثل 0 = محول مثالي).
  hint?: string;
};
export type BooleanPropDef = { key: string; label: string; type: "boolean"; default: boolean; on: string; off: string };
export type PropDef = NumberPropDef | BooleanPropDef;

// موجبة تمامًا (> 0): مقاومة، سعة، تواتر، توتر مولد... الصفر يجعل النموذج بلا معنى.
const POSITIVE = { min: 0, minExclusive: true } as const;
// الصفر مقبول (≥ 0): عتبات النماذج المثالية، مثل الثنائي والثايرستور المثاليين (عتبة 0 V) في القوالب.
const NON_NEGATIVE = { min: 0 } as const;

export type CategoryId =
  | "basics"
  | "measure"
  | "logic"
  | "memory"
  | "timing"
  | "electronics"
  | "acquisition"
  | "power";

export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: "basics", label: "أساسيات" },
  { id: "measure", label: "أجهزة القياس" },
  { id: "logic", label: "المنطق" },
  { id: "memory", label: "الذاكرة والعد" },
  { id: "timing", label: "الزمن" },
  { id: "electronics", label: "الإلكترونيات" },
  { id: "acquisition", label: "اكتساب المعلومات" },
  { id: "power", label: "الطاقة والتيار المتناوب" },
];

// planned = يمكن رسمه، لكن لا يحاكيه أي محرك بعد.
// dc = يحاكيه محرك التيار المستمر (simulate.ts). logic = يحاكيه محرك المنطق (logic.ts).
export type SimulationSupport = "planned" | "dc" | "logic";

export type ComponentDef = {
  label: string;
  french: string;
  category: CategoryId;
  prefix: string;
  terminals: Terminal[];
  // مستطيل الإحاطة بالبكسل، يُستعمل للتحديد والنقر.
  box: { x: number; y: number; w: number; h: number };
  props: PropDef[];
  // الخاصية التي تُكتب بجانب العنصر على اللوحة.
  mainProp?: string;
  // كل عنصر يمكن رسمه. simulation: هل يحسبه محرك، وأيّ محرك.
  simulation: SimulationSupport;
  // للعناصر planned فقط: لماذا لا تُحاكى بعد. تُعرض للطالب في القائمة ولوحة الخصائص وعند التشغيل.
  plannedReason?: string;
};

const twoTerminal: Terminal[] = [
  { name: "1", x: -2, y: 0 },
  { name: "2", x: 2, y: 0 },
];
const twoBox = { x: -40, y: -16, w: 80, h: 32 };

// وضع جهاز القياس في دارة فيها تيار متناوب: DC يعرض القيمة المتوسطة، و AC القيمة المنتجة (على دور كامل).
const meterMode: PropDef = { key: "ac", label: "الوضع", type: "boolean", default: false, on: "AC (القيمة المنتجة)", off: "DC (القيمة المتوسطة)" };

// الثايرستور والترياك: توتر الحالة المارة، وتيار القدح الأدنى في الزناد، وتيار الإمساك.
const thyristorProps: PropDef[] = [
  { key: "threshold", label: "التوتر في الحالة المارة VT", type: "number", unit: "V", default: 0.7, ...NON_NEGATIVE },
  { key: "igt", label: "تيار القدح IGT", type: "number", unit: "A", default: 0.01, ...POSITIVE },
  { key: "ih", label: "تيار الإمساك IH", type: "number", unit: "A", default: 0.001, ...POSITIVE },
];

const gate2: Terminal[] = [
  { name: "A", x: -3, y: -1 },
  { name: "B", x: -3, y: 1 },
  { name: "S", x: 3, y: 0 },
];
const gateBox = { x: -60, y: -32, w: 120, h: 64 };

const outputs4 = (x: number): Terminal[] =>
  [0, 1, 2, 3].map((i) => ({ name: `Q${i}`, x, y: -3 + i * 2 }));

// كل تعريف يذكر محركه صراحة (planned مع سببه)، حتى لا يبدو عنصر محاكى وهو ليس كذلك أو العكس.
const def = (d: ComponentDef): ComponentDef => d;

export const CATALOG = {
  // أساسيات
  dc_source: def({
    label: "مولد جهد مستمر",
    simulation: "dc",
    french: "Générateur de tension continue",
    category: "basics",
    prefix: "G",
    terminals: [
      { name: "+", x: -2, y: 0 },
      { name: "−", x: 2, y: 0 },
    ],
    box: { x: -40, y: -24, w: 80, h: 44 },
    // بلا حد أدنى: 0 V مولد بلا قوة محركة، والقيمة السالبة تعكس القطبية (يختبرهما diodes.test و transistors.test).
    props: [{ key: "voltage", label: "الجهد", type: "number", unit: "V", default: 12 }],
    mainProp: "voltage",
  }),
  resistor: def({
    label: "مقاومة",
    simulation: "dc",
    french: "Résistance",
    category: "basics",
    prefix: "R",
    terminals: twoTerminal,
    box: twoBox,
    props: [{ key: "resistance", label: "المقاومة", type: "number", unit: "Ω", default: 1000, ...POSITIVE }],
    mainProp: "resistance",
  }),
  rheostat: def({
    label: "مقاومة متغيرة",
    simulation: "dc",
    french: "Rhéostat",
    category: "basics",
    prefix: "Rh",
    terminals: twoTerminal,
    box: { x: -40, y: -20, w: 80, h: 40 },
    props: [{ key: "resistance", label: "المقاومة", type: "number", unit: "Ω", default: 100, ...POSITIVE }],
    mainProp: "resistance",
  }),
  switch: def({
    label: "قاطعة",
    simulation: "dc",
    french: "Interrupteur",
    category: "basics",
    prefix: "K",
    terminals: twoTerminal,
    box: twoBox,
    props: [{ key: "closed", label: "الحالة", type: "boolean", default: false, on: "مغلقة", off: "مفتوحة" }],
  }),
  push_button: def({
    label: "زر ضاغط",
    simulation: "dc",
    french: "Bouton poussoir",
    category: "basics",
    prefix: "BP",
    terminals: twoTerminal,
    box: { x: -40, y: -20, w: 80, h: 36 },
    props: [{ key: "pressed", label: "الحالة", type: "boolean", default: false, on: "مضغوط", off: "محرر" }],
  }),
  lamp: def({
    label: "مصباح",
    simulation: "dc",
    french: "Lampe",
    category: "basics",
    prefix: "H",
    terminals: twoTerminal,
    box: twoBox,
    props: [
      { key: "ratedVoltage", label: "الجهد الاسمي", type: "number", unit: "V", default: 12, ...POSITIVE },
      { key: "ratedPower", label: "الاستطاعة الاسمية", type: "number", unit: "W", default: 5, ...POSITIVE },
    ],
  }),
  ground: def({
    label: "أرضي",
    simulation: "dc",
    french: "Masse",
    category: "basics",
    prefix: "M",
    terminals: [{ name: "0", x: 0, y: 0 }],
    box: { x: -16, y: -4, w: 32, h: 28 },
    props: [],
  }),

  // أجهزة القياس
  ammeter: def({
    label: "أمبيرمتر",
    simulation: "dc",
    french: "Ampèremètre",
    category: "measure",
    prefix: "A",
    terminals: twoTerminal,
    box: twoBox,
    props: [meterMode],
  }),
  voltmeter: def({
    label: "فولطمتر",
    simulation: "dc",
    french: "Voltmètre",
    category: "measure",
    prefix: "V",
    terminals: twoTerminal,
    box: twoBox,
    props: [meterMode],
  }),
  oscilloscope: def({
    label: "راسم الاهتزاز",
    simulation: "dc",
    french: "Oscilloscope",
    category: "measure",
    prefix: "Osc",
    terminals: [
      { name: "Y1", x: -3, y: -1 },
      { name: "Y2", x: -3, y: 1 },
      { name: "⏚", x: 0, y: 3 },
    ],
    box: { x: -60, y: -40, w: 100, h: 100 },
    props: [],
  }),

  // المنطق
  logic_input: def({
    label: "مدخل منطقي",
    simulation: "logic",
    french: "Entrée logique",
    category: "logic",
    prefix: "IN",
    terminals: [{ name: "S", x: 2, y: 0 }],
    box: { x: -28, y: -16, w: 68, h: 32 },
    props: [{ key: "high", label: "القيمة", type: "boolean", default: false, on: "1", off: "0" }],
  }),
  logic_probe: def({
    label: "مبيّن منطقي",
    simulation: "logic",
    french: "Indicateur logique",
    category: "logic",
    prefix: "OUT",
    terminals: [{ name: "E", x: -2, y: 0 }],
    box: { x: -40, y: -16, w: 56, h: 32 },
    props: [],
  }),
  not_gate: def({
    label: "بوابة NON",
    simulation: "logic",
    french: "Porte NON",
    category: "logic",
    prefix: "U",
    terminals: [
      { name: "A", x: -3, y: 0 },
      { name: "S", x: 3, y: 0 },
    ],
    box: { x: -60, y: -24, w: 120, h: 48 },
    props: [],
  }),
  and_gate: def({ simulation: "logic", label: "بوابة ET", french: "Porte ET", category: "logic", prefix: "U", terminals: gate2, box: gateBox, props: [] }),
  or_gate: def({ simulation: "logic", label: "بوابة OU", french: "Porte OU", category: "logic", prefix: "U", terminals: gate2, box: gateBox, props: [] }),
  nand_gate: def({ simulation: "logic", label: "بوابة NON-ET", french: "Porte NON-ET", category: "logic", prefix: "U", terminals: gate2, box: gateBox, props: [] }),
  nor_gate: def({ simulation: "logic", label: "بوابة NON-OU", french: "Porte NON-OU", category: "logic", prefix: "U", terminals: gate2, box: gateBox, props: [] }),
  xor_gate: def({ simulation: "logic", label: "بوابة OU المقصية", french: "Porte OU exclusif", category: "logic", prefix: "U", terminals: gate2, box: gateBox, props: [] }),

  // الذاكرة والعد
  rs_latch: def({
    label: "قلاب RS",
    simulation: "logic",
    french: "Bascule RS",
    category: "memory",
    prefix: "B",
    terminals: [
      { name: "S", x: -3, y: -1 },
      { name: "R", x: -3, y: 1 },
      { name: "Q", x: 3, y: -1 },
      { name: "Q̄", x: 3, y: 1 },
    ],
    box: { x: -60, y: -44, w: 120, h: 88 },
    props: [],
  }),
  d_flipflop: def({
    label: "قلاب D",
    simulation: "logic",
    french: "Bascule D",
    category: "memory",
    prefix: "B",
    terminals: [
      { name: "D", x: -3, y: -1 },
      { name: "C", x: -3, y: 1 },
      { name: "Q", x: 3, y: -1 },
      { name: "Q̄", x: 3, y: 1 },
    ],
    box: { x: -60, y: -44, w: 120, h: 88 },
    props: [],
  }),
  jk_flipflop: def({
    label: "قلاب JK",
    simulation: "logic",
    french: "Bascule JK",
    category: "memory",
    prefix: "B",
    terminals: [
      { name: "J", x: -3, y: -2 },
      { name: "C", x: -3, y: 0 },
      { name: "K", x: -3, y: 2 },
      { name: "Q", x: 3, y: -1 },
      { name: "Q̄", x: 3, y: 1 },
    ],
    box: { x: -60, y: -64, w: 120, h: 128 },
    props: [],
  }),
  counter4: def({
    label: "عداد 4 بت",
    simulation: "logic",
    french: "Compteur 4 bits",
    category: "memory",
    prefix: "CT",
    terminals: [{ name: "C", x: -3, y: -1 }, { name: "R", x: -3, y: 1 }, ...outputs4(3)],
    box: { x: -60, y: -84, w: 120, h: 168 },
    props: [],
  }),
  shift_register4: def({
    label: "سجل إزاحة 4 بت",
    simulation: "logic",
    french: "Registre à décalage 4 bits",
    category: "memory",
    prefix: "RG",
    terminals: [{ name: "D", x: -3, y: -1 }, { name: "C", x: -3, y: 1 }, ...outputs4(3)],
    box: { x: -60, y: -84, w: 120, h: 168 },
    props: [],
  }),

  // الزمن
  capacitor: def({
    label: "مكثفة",
    simulation: "dc",
    french: "Condensateur",
    category: "timing",
    prefix: "C",
    terminals: twoTerminal,
    box: twoBox,
    props: [{ key: "capacitance", label: "السعة", type: "number", unit: "F", default: 100e-6, ...POSITIVE }],
    mainProp: "capacitance",
  }),
  inductor: def({
    label: "وشيعة",
    simulation: "dc",
    french: "Bobine",
    category: "timing",
    prefix: "L",
    terminals: twoTerminal,
    box: twoBox,
    props: [{ key: "inductance", label: "الذاتية", type: "number", unit: "H", default: 10e-3, ...POSITIVE }],
    mainProp: "inductance",
  }),
  timer555: def({
    label: "مؤجل NE555",
    simulation: "dc",
    french: "Temporisateur NE555",
    category: "timing",
    prefix: "U",
    terminals: [
      { name: "TRIG", x: -4, y: -2 },
      { name: "THR", x: -4, y: 0 },
      { name: "DIS", x: -4, y: 2 },
      { name: "OUT", x: 4, y: -2 },
      { name: "RST", x: 4, y: 0 },
      { name: "CV", x: 4, y: 2 },
      { name: "VCC", x: 0, y: -4 },
      { name: "GND", x: 0, y: 4 },
    ],
    box: { x: -80, y: -80, w: 160, h: 160 },
    props: [],
  }),

  // الإلكترونيات
  diode: def({
    label: "ثنائي",
    simulation: "dc",
    french: "Diode",
    category: "electronics",
    prefix: "D",
    terminals: [
      { name: "A", x: -2, y: 0 },
      { name: "K", x: 2, y: 0 },
    ],
    box: twoBox,
    props: [
      { key: "threshold", label: "عتبة التوصيل", type: "number", unit: "V", default: 0.7, ...NON_NEGATIVE },
      { key: "maxCurrent", label: "أقصى شدة", type: "number", unit: "A", default: 1, ...POSITIVE },
    ],
  }),
  zener: def({
    label: "ثنائي زينر",
    simulation: "dc",
    french: "Diode Zener",
    category: "electronics",
    prefix: "DZ",
    terminals: [
      { name: "A", x: -2, y: 0 },
      { name: "K", x: 2, y: 0 },
    ],
    box: twoBox,
    props: [
      { key: "zenerVoltage", label: "جهد زينر", type: "number", unit: "V", default: 5.1, ...POSITIVE },
      { key: "threshold", label: "عتبة التوصيل المباشر", type: "number", unit: "V", default: 0.7, ...NON_NEGATIVE },
    ],
    mainProp: "zenerVoltage",
  }),
  led: def({
    label: "ثنائي ضوئي (LED)",
    simulation: "dc",
    french: "Diode électroluminescente",
    category: "electronics",
    prefix: "LED",
    terminals: [
      { name: "A", x: -2, y: 0 },
      { name: "K", x: 2, y: 0 },
    ],
    box: { x: -40, y: -28, w: 80, h: 44 },
    props: [
      { key: "threshold", label: "عتبة التوصيل", type: "number", unit: "V", default: 2, ...NON_NEGATIVE },
      { key: "ratedCurrent", label: "الشدة الاسمية", type: "number", unit: "A", default: 0.02, ...POSITIVE },
    ],
  }),
  npn: def({
    label: "ترانزستور NPN",
    simulation: "dc",
    french: "Transistor NPN",
    category: "electronics",
    prefix: "T",
    terminals: [
      { name: "B", x: -2, y: 0 },
      { name: "C", x: 1, y: -2 },
      { name: "E", x: 1, y: 2 },
    ],
    box: { x: -40, y: -40, w: 72, h: 80 },
    props: [
      { key: "beta", label: "معامل التضخيم β", type: "number", unit: "", default: 100, min: 1 },
      { key: "vbe", label: "VBE", type: "number", unit: "V", default: 0.7, ...POSITIVE },
      { key: "vceSat", label: "VCE في الإشباع", type: "number", unit: "V", default: 0.2, ...POSITIVE },
      { key: "maxCurrent", label: "أقصى IC", type: "number", unit: "A", default: 0.6, ...POSITIVE },
    ],
    mainProp: "beta",
  }),
  nmos: def({
    label: "ترانزستور MOSFET (N)",
    simulation: "dc",
    french: "MOSFET canal N",
    category: "electronics",
    prefix: "T",
    terminals: [
      { name: "G", x: -2, y: 0 },
      { name: "D", x: 1, y: -2 },
      { name: "S", x: 1, y: 2 },
    ],
    box: { x: -40, y: -40, w: 72, h: 80 },
    props: [
      { key: "vth", label: "عتبة VGS", type: "number", unit: "V", default: 2, ...POSITIVE },
      { key: "rdsOn", label: "RDS في التوصيل", type: "number", unit: "Ω", default: 0.1, min: 0.001 },
      { key: "maxCurrent", label: "أقصى ID", type: "number", unit: "A", default: 10, ...POSITIVE },
    ],
  }),
  thyristor: def({
    label: "ثايرستور",
    simulation: "dc",
    french: "Thyristor",
    category: "electronics",
    prefix: "Th",
    terminals: [
      { name: "A", x: -2, y: 0 },
      { name: "K", x: 2, y: 0 },
      { name: "G", x: 1, y: 2 },
    ],
    box: { x: -40, y: -16, w: 80, h: 56 },
    props: thyristorProps,
  }),
  opamp: def({
    label: "مضخم عملي",
    simulation: "planned",
    plannedReason: "نموذجه (التضخيم الكبير جدًا، والإشباع عند جهدي التغذية) لم يُبنَ بعد.",
    french: "Amplificateur opérationnel",
    category: "electronics",
    prefix: "AO",
    terminals: [
      { name: "−", x: -3, y: -1 },
      { name: "+", x: -3, y: 1 },
      { name: "S", x: 3, y: 0 },
    ],
    box: { x: -60, y: -44, w: 120, h: 88 },
    props: [],
  }),

  // الطاقة والتيار المتناوب
  ac_source: def({
    label: "مولد جهد متناوب",
    simulation: "dc",
    french: "Générateur de tension alternative",
    category: "power",
    prefix: "G",
    terminals: twoTerminal,
    box: twoBox,
    props: [
      { key: "voltage", label: "القيمة المنتجة", type: "number", unit: "V", default: 12, ...POSITIVE },
      { key: "frequency", label: "التواتر", type: "number", unit: "Hz", default: 50, ...POSITIVE },
    ],
    mainProp: "voltage",
  }),
  // نبضات قدح متزامنة مع المولد المتناوب: نبضة عند الزاوية α من كل دور (و α + 180° إن اخترنا النوبتين).
  // تُوصل بين الزناد G والمهبط K (أو A1 للترياك).
  gate_driver: def({
    label: "مولد نبضات القدح",
    simulation: "dc",
    french: "Circuit de commande de gâchette",
    category: "power",
    prefix: "CG",
    terminals: [
      { name: "G", x: -2, y: 0 },
      { name: "K", x: 2, y: 0 },
    ],
    box: twoBox,
    props: [
      // α = 0° مقبولة (قدح عند بداية النوبة)، و α ≥ 360° تكرار لزاوية أصغر.
      { key: "alpha", label: "زاوية القدح α", type: "number", unit: "°", default: 90, min: 0, max: 360, maxExclusive: true },
      // نبضة لا تتجاوز نصف دور، فلا تتداخل نبضتا النوبتين.
      { key: "width", label: "عرض النبضة", type: "number", unit: "°", default: 18, ...POSITIVE, max: 180 },
      { key: "both", label: "النوبات", type: "boolean", default: false, on: "النوبتان (α و α + 180°)", off: "النوبة الموجبة فقط" },
    ],
    mainProp: "alpha",
  }),
  transformer: def({
    label: "محول أحادي الطور",
    simulation: "dc",
    french: "Transformateur monophasé",
    category: "power",
    prefix: "TR",
    terminals: [
      { name: "P1", x: -3, y: -2 },
      { name: "P2", x: -3, y: 2 },
      { name: "S1", x: 3, y: -2 },
      { name: "S2", x: 3, y: 2 },
    ],
    box: { x: -60, y: -44, w: 120, h: 88 },
    // نموذج كاب: المقادير مُرجَعة إلى الثانوي (Rs، Xs) وإلى الأولي (Rf، Xm). الممانعتان عند تواتر المولد.
    // 0 مقبول في الأربعة: محول مثالي (يختبره transformer.test). في Rf و Xm يعني 0 أن الفرع غير موجود.
    props: [
      { key: "ratio", label: "نسبة التحويل m", type: "number", unit: "", default: 0.1, ...POSITIVE },
      { key: "rs", label: "المقاومة المرجعة إلى الثانوي Rs", type: "number", unit: "Ω", default: 0.2, ...NON_NEGATIVE },
      { key: "xs", label: "ممانعة التسرب المرجعة إلى الثانوي Xs", type: "number", unit: "Ω", default: 0.3, ...NON_NEGATIVE },
      { key: "rf", label: "مقاومة الضياعات الحديدية Rf", type: "number", unit: "Ω", default: 20_000, ...NON_NEGATIVE, hint: "0 = بلا ضياعات حديدية (Rf لانهائية، محول مثالي)." },
      { key: "xm", label: "ممانعة التمغنط Xm", type: "number", unit: "Ω", default: 10_000, ...NON_NEGATIVE, hint: "0 = بلا تيار تمغنط (Xm لانهائية، محول مثالي)." },
    ],
    mainProp: "ratio",
  }),
  three_phase_source: def({
    label: "منبع ثلاثي الطور",
    simulation: "dc",
    french: "Source triphasée",
    category: "power",
    prefix: "G",
    terminals: [
      { name: "L1", x: 3, y: -3 },
      { name: "L2", x: 3, y: -1 },
      { name: "L3", x: 3, y: 1 },
      { name: "N", x: 3, y: 3 },
    ],
    box: { x: -40, y: -72, w: 104, h: 144 },
    props: [
      { key: "voltage", label: "الجهد البسيط", type: "number", unit: "V", default: 230, ...POSITIVE },
      { key: "frequency", label: "التواتر", type: "number", unit: "Hz", default: 50, ...POSITIVE },
    ],
    mainProp: "voltage",
  }),
  // عناصر أضيفت حسب التوزيع السنوي الرسمي (docs/document.pdf)
  wattmeter: def({
    label: "واطمتر",
    simulation: "dc",
    french: "Wattmètre",
    category: "measure",
    prefix: "W",
    terminals: [
      { name: "I1", x: -2, y: 0 },
      { name: "I2", x: 2, y: 0 },
      { name: "U1", x: -1, y: 2 },
      { name: "U2", x: 1, y: 2 },
    ],
    box: { x: -40, y: -20, w: 80, h: 64 },
    props: [],
  }),
  clock: def({
    label: "مولد ساعة",
    simulation: "logic",
    french: "Horloge",
    category: "logic",
    prefix: "CLK",
    terminals: [{ name: "S", x: 2, y: 0 }],
    box: { x: -28, y: -16, w: 68, h: 32 },
    props: [{ key: "frequency", label: "التواتر", type: "number", unit: "Hz", default: 1, ...POSITIVE }],
    mainProp: "frequency",
  }),
  t_flipflop: def({
    label: "قلاب T",
    simulation: "logic",
    french: "Bascule T",
    category: "memory",
    prefix: "B",
    terminals: [
      { name: "T", x: -3, y: -1 },
      { name: "C", x: -3, y: 1 },
      { name: "Q", x: 3, y: -1 },
      { name: "Q̄", x: 3, y: 1 },
    ],
    box: { x: -60, y: -44, w: 120, h: 88 },
    props: [],
  }),
  rsh_flipflop: def({
    label: "قلاب RSH",
    simulation: "logic",
    french: "Bascule RSH",
    category: "memory",
    prefix: "B",
    terminals: [
      { name: "S", x: -3, y: -2 },
      { name: "H", x: -3, y: 0 },
      { name: "R", x: -3, y: 2 },
      { name: "Q", x: 3, y: -1 },
      { name: "Q̄", x: 3, y: 1 },
    ],
    box: { x: -60, y: -64, w: 120, h: 128 },
    props: [],
  }),
  relay: def({
    label: "مرحل",
    simulation: "dc",
    french: "Relais",
    category: "basics",
    prefix: "KA",
    terminals: [
      { name: "A1", x: -3, y: -1 },
      { name: "A2", x: -3, y: 1 },
      { name: "13", x: 3, y: -1 },
      { name: "14", x: 3, y: 1 },
    ],
    box: { x: -60, y: -32, w: 120, h: 64 },
    props: [
      { key: "ratedVoltage", label: "توتر الوشيعة الاسمي", type: "number", unit: "V", default: 12, ...POSITIVE },
      { key: "coilResistance", label: "مقاومة الوشيعة", type: "number", unit: "Ω", default: 400, min: 1 },
    ],
  }),
  triac: def({
    label: "ترياك",
    simulation: "dc",
    french: "Triac",
    category: "electronics",
    prefix: "Tr",
    terminals: [
      { name: "A1", x: -2, y: 0 },
      { name: "A2", x: 2, y: 0 },
      { name: "G", x: -1, y: 2 },
    ],
    box: { x: -40, y: -16, w: 80, h: 56 },
    props: thyristorProps,
  }),
  optotriac: def({
    label: "ترياك ضوئي",
    simulation: "dc",
    french: "Optotriac",
    category: "electronics",
    prefix: "U",
    terminals: [
      { name: "A", x: -3, y: -1 },
      { name: "K", x: -3, y: 1 },
      { name: "A1", x: 3, y: -1 },
      { name: "A2", x: 3, y: 1 },
    ],
    box: { x: -60, y: -36, w: 120, h: 72 },
    props: [
      { key: "ledThreshold", label: "عتبة الثنائي الضوئي", type: "number", unit: "V", default: 1.2, ...NON_NEGATIVE },
      { key: "ift", label: "شدة القدح IFT", type: "number", unit: "A", default: 0.01, ...POSITIVE },
      { key: "threshold", label: "توتر الترياك المار VT", type: "number", unit: "V", default: 0.7, ...NON_NEGATIVE },
      { key: "ih", label: "تيار الإمساك IH", type: "number", unit: "A", default: 0.001, ...POSITIVE },
    ],
  }),
  darlington: def({
    label: "تركيب دارلنغتون",
    simulation: "dc",
    french: "Montage Darlington",
    category: "electronics",
    prefix: "T",
    terminals: [
      { name: "B", x: -2, y: 0 },
      { name: "C", x: 1, y: -2 },
      { name: "E", x: 1, y: 2 },
    ],
    box: { x: -40, y: -40, w: 72, h: 80 },
    props: [
      { key: "beta1", label: "β1", type: "number", unit: "", default: 100, min: 1 },
      { key: "beta2", label: "β2", type: "number", unit: "", default: 100, min: 1 },
      { key: "vbe", label: "VBE لكل ترانزستور", type: "number", unit: "V", default: 0.7, ...POSITIVE },
      { key: "vceSat", label: "VCE في الإشباع", type: "number", unit: "V", default: 0.9, ...POSITIVE },
      { key: "maxCurrent", label: "أقصى IC", type: "number", unit: "A", default: 5, ...POSITIVE },
    ],
  }),
  inductive_sensor: def({
    label: "ملتقط جوار حثي",
    simulation: "planned",
    plannedReason: "محاكاته تحتاج جسمًا معدنيًا يقترب منه ومسافة اكتشاف، وهذا لم يُبنَ بعد.",
    french: "Détecteur de proximité inductif",
    category: "acquisition",
    prefix: "S",
    terminals: [
      { name: "+", x: -2, y: -1 },
      { name: "−", x: -2, y: 1 },
      { name: "S", x: 2, y: 0 },
    ],
    box: { x: -40, y: -32, w: 80, h: 64 },
    props: [],
  }),
  capacitive_sensor: def({
    label: "ملتقط جوار سعوي",
    simulation: "planned",
    plannedReason: "محاكاته تحتاج جسمًا يقترب منه ومسافة اكتشاف، وهذا لم يُبنَ بعد.",
    french: "Détecteur de proximité capacitif",
    category: "acquisition",
    prefix: "S",
    terminals: [
      { name: "+", x: -2, y: -1 },
      { name: "−", x: -2, y: 1 },
      { name: "S", x: 2, y: 0 },
    ],
    box: { x: -40, y: -32, w: 80, h: 64 },
    props: [],
  }),
  async_motor: def({
    label: "محرك لاتزامني ثلاثي الطور",
    simulation: "planned",
    plannedReason: "نموذجه (الدارة المكافئة لكل طور، والانزلاق، والعزم) لم يُعتمد بعد.",
    french: "Moteur asynchrone triphasé",
    category: "power",
    prefix: "M",
    terminals: [
      { name: "U", x: -1, y: -3 },
      { name: "V", x: 0, y: -3 },
      { name: "W", x: 1, y: -3 },
    ],
    box: { x: -32, y: -60, w: 64, h: 92 },
    props: [],
  }),
  stepper_motor: def({
    label: "محرك خطوة/خطوة",
    simulation: "planned",
    plannedReason: "نموذجه (تتابع تغذية الملفات وزاوية الخطوة) لم يُبنَ بعد.",
    french: "Moteur pas à pas",
    category: "power",
    prefix: "M",
    terminals: [
      { name: "A", x: -3, y: -3 },
      { name: "B", x: -3, y: -1 },
      { name: "C", x: -3, y: 1 },
      { name: "D", x: -3, y: 3 },
    ],
    box: { x: -60, y: -64, w: 96, h: 128 },
    props: [],
  }),
} satisfies Record<string, ComponentDef>;

export type ComponentKind = keyof typeof CATALOG;

export const COMPONENT_KINDS = Object.keys(CATALOG) as ComponentKind[];

export function isComponentKind(value: unknown): value is ComponentKind {
  return typeof value === "string" && value in CATALOG;
}

export function getDef(kind: ComponentKind): ComponentDef {
  return CATALOG[kind];
}

export function defaultProps(kind: ComponentKind): Record<string, number | boolean> {
  return Object.fromEntries(getDef(kind).props.map((p) => [p.key, p.default]));
}
