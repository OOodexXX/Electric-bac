// أقسام القائمة الرئيسية (القسم 4 في docs/spec.md).
// phase = رقم مرحلة التنفيذ التي يُبنى فيها القسم (القسم 20).
export type NavItem = {
  href: string;
  label: string;
  description: string;
  phase: number;
};

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "لوحة الطالب",
    description: "تابع تعلمك، خطة المراجعة، نقاط تحتاج إلى تحسين، وتحدي اليوم.",
    phase: 1,
  },
  {
    href: "/curriculum",
    label: "المنهج",
    description: "المحاور والوحدات والدروس مرتبة حسب البرنامج الدراسي.",
    phase: 1,
  },
  {
    href: "/lab",
    label: "المختبر",
    description: "محاكاة حرة للدارات الكهربائية والمنطقية: غيّر الدارة وتحكم فيها كما تريد.",
    phase: 2,
  },
  {
    href: "/exercises",
    label: "التطبيقات",
    description: "بنك تمارين مع تصحيح مفصل وحلول خطوة بخطوة.",
    phase: 1,
  },
  {
    href: "/troubleshooting",
    label: "حل المشكلات",
    description: "مختبر اكتشاف الأخطاء: ألغاز هندسية بتلميحات متدرجة.",
    phase: 4,
  },
  {
    href: "/community",
    label: "مجتمع الطلاب",
    description: "أسئلة وأجوبة بين الطلاب والأساتذة.",
    phase: 5,
  },
  {
    href: "/assistant",
    label: "المرشد الكهربائي",
    description: "مساعد ذكاء اصطناعي مرتبط بمحتوى المنصة المعتمد.",
    phase: 6,
  },
  {
    href: "/bac",
    label: "امتحانات البكالوريا",
    description: "مواضيع البكالوريا مع فيديو للمصنع المدروس، وتوقيت حقيقي وتصحيح.",
    phase: 7,
  },
];

export function getNavItem(href: string): NavItem {
  const item = NAV_ITEMS.find((i) => i.href === href);
  if (!item) throw new Error(`Unknown nav item: ${href}`);
  return item;
}
