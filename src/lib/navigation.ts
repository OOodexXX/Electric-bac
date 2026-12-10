// أقسام القائمة الرئيسية (القسم 4 في docs/spec.md).
// phase = رقم مرحلة التنفيذ التي يُبنى فيها القسم (القسم 20).
// status = ما يقدمه القسم الآن فعلًا (EB-006 في docs/development-roadmap.md، 3.2). الشريط العلوي وبطاقات
// الصفحة الرئيسية والتذييل وصفحة «قريبًا» تقرؤها من هنا، فلا يَعِد مكان بما لا يقدمه القسم.
//   available: يعمل.
//   partial: يعمل جزء منه، و pending يذكر ما لم يُبنَ بعد.
//   planned: لم يُبنَ بعد، وصفحته SectionPlaceholder (يتحقق navigation.test.ts من ذلك).
export type SectionStatus = "available" | "partial" | "planned";

export const SECTION_STATUS_LABELS: Record<SectionStatus, string> = {
  available: "متاح",
  partial: "جزئي",
  planned: "قريبًا",
};

export type NavItem = {
  href: string;
  label: string;
  // ما يقدمه القسم الآن. لقسم planned: ما سيقدمه.
  description: string;
  phase: number;
  status: SectionStatus;
  // لقسم partial فقط: ما لم يُبنَ بعد.
  pending?: string;
};

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "لوحة الطالب",
    description: "تابع ما فتحته من دروس ودارات، وارجع إلى آخر ما عملت عليه. يُحفظ في هذا المتصفح فقط.",
    phase: 1,
    status: "partial",
    pending: "خطة المراجعة، ونقاط تحتاج إلى تحسين، وتحدي اليوم.",
  },
  {
    href: "/curriculum",
    label: "المنهج",
    description: "المحاور والدروس مرتبة حسب المخطط الرسمي 2026/2027، مع شروح الدروس المكتوبة حتى الآن ودارات المختبر المرتبطة بها.",
    phase: 1,
    status: "available",
  },
  {
    href: "/lab",
    label: "المختبر",
    description: "محاكاة حرة للدارات الكهربائية والمنطقية: غيّر الدارة وتحكم فيها كما تريد.",
    phase: 2,
    status: "available",
  },
  {
    href: "/exercises",
    label: "التطبيقات",
    description: "تمارين مرتبة حسب المحور والدرس، مع حل مفصل تفتحه بعد أن تحاول.",
    phase: 1,
    status: "partial",
    pending: "التصحيح الآلي لإجابتك وحفظ محاولاتك.",
  },
  {
    href: "/troubleshooting",
    label: "حل المشكلات",
    description: "مختبر لاكتشاف الأخطاء، فيه ألغاز هندسية بتلميحات متدرجة.",
    phase: 4,
    status: "planned",
  },
  {
    href: "/community",
    label: "مجتمع الطلاب",
    description: "أسئلة وأجوبة بين الطلاب والأساتذة.",
    phase: 5,
    status: "planned",
  },
  {
    href: "/assistant",
    label: "المرشد الكهربائي",
    description: "مساعد ذكاء اصطناعي مرتبط بمحتوى المنصة المعتمد.",
    phase: 6,
    status: "planned",
  },
  {
    href: "/bac",
    label: "امتحانات البكالوريا",
    description: "مواضيع البكالوريا مع فيديو للمصنع المدروس، وتوقيت حقيقي وتصحيح.",
    phase: 7,
    status: "planned",
  },
];

export function getNavItem(href: string): NavItem {
  const item = NAV_ITEMS.find((i) => i.href === href);
  if (!item) throw new Error(`Unknown nav item: ${href}`);
  return item;
}

// الأقسام التي يمكن استعمالها الآن (متاحة أو جزئية)، والأقسام التي لم تُبنَ بعد.
export const usableNavItems = (): NavItem[] => NAV_ITEMS.filter((i) => i.status !== "planned");
export const plannedNavItems = (): NavItem[] => NAV_ITEMS.filter((i) => i.status === "planned");

// هل الرابط href هو القسم المفتوح؟ المسار نفسه أو صفحة داخله، لا مسار يبدأ بالحروف نفسها فقط
// (‎/curriculum-old‎ ليس داخل ‎/curriculum‎). الجذر ‎/‎ لا يُضيء كل الأقسام.
export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
