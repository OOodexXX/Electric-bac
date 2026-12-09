import type { Metadata } from "next";
import { CircuitEditor } from "@/components/lab/CircuitEditor";
import type { LessonLink } from "@/components/lab/TemplateInfo";
import { getCurriculum, lessonHref } from "@/lib/curriculum";

export const metadata: Metadata = { title: "المختبر" };

export default async function LabPage() {
  // روابط الدروس لشرح القوالب: عنوان الدرس ورقم حصته ورابطه.
  const { axes } = await getCurriculum();
  const lessons: Record<string, LessonLink> = {};
  for (const axis of axes) {
    for (const lesson of axis.lessons) {
      lessons[lesson.slug] = { title: lesson.title, href: lessonHref(axis, lesson), session: lesson.session };
    }
  }

  return (
    // المختبر يبقى نهاريًا دائمًا: ألوان الرسوم والأسلاك والمنحنيات مصممة للخلفية البيضاء.
    <div data-theme="light" className="bg-surface text-ink">
      <h1 className="sr-only">مختبر الدارات</h1>
      <CircuitEditor lessons={lessons} />
    </div>
  );
}
