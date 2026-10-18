// تبويبات صفحة الدرس (القسم 7 في docs/spec.md).
// placeholder = ما سيحتويه التبويب، يظهر ما دام التبويب بلا محتوى.

export const LESSON_TABS = [
  { id: "simple", label: "الفهم المبسط", placeholder: "شرح الفكرة بلغة سهلة مع مثال واقعي." },
  { id: "scientific", label: "الشرح العلمي", placeholder: "تعريفات دقيقة، قوانين، رسوم، معادلات، ووحدات القياس." },
  { id: "math", label: "التفسير الرياضي", placeholder: "اشتقاق القوانين، تفسير الرموز، وخطوات الحساب." },
  { id: "diagram", label: "المخطط التفاعلي", placeholder: "الدارة المرتبطة بالدرس مع إمكانية تغيير القيم ومشاهدة النتائج." },
  { id: "experiment", label: "تجربة افتراضية", placeholder: "نشاط موجه: توقّع، غيّر، شغّل، ثم قارن النتيجة بتوقعك." },
  { id: "example", label: "مثال محلول", placeholder: "تمرين بالمعطيات والمطلوب وخطوات الحل والتحقق." },
  { id: "mistakes", label: "أخطاء شائعة", placeholder: "أخطاء الوحدات والإشارات والتوصيلات والقوانين، مع سبب خطئها." },
  { id: "quiz", label: "اختبر نفسك", placeholder: "أسئلة قصيرة قبل اعتبار الدرس مكتملًا." },
  { id: "glossary", label: "معجم المصطلحات", placeholder: "المصطلح العربي، والمقابل الفرنسي، والتعريف المبسط." },
  { id: "related", label: "الدروس المرتبطة", placeholder: "الدروس التي يعتمد عليها هذا الدرس أو تكمله." },
] as const;

export type LessonTabId = (typeof LESSON_TABS)[number]["id"];
