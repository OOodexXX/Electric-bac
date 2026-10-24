import type { Metadata } from "next";
import { StudentDashboard } from "@/components/StudentDashboard";
import { TEMPLATES, templateHref } from "@/lib/circuit/templates";
import { getCurriculum, lessonHref } from "@/lib/curriculum";
import { getNavItem } from "@/lib/navigation";
import { buildDashboardCatalog } from "@/lib/progress/summary";

export const metadata: Metadata = { title: getNavItem("/dashboard").label };

// المنهج والقوالب تُقرأ على الخادم، والتقدم يُقرأ في المتصفح (StudentDashboard).
export default async function DashboardPage() {
  const catalog = buildDashboardCatalog(await getCurriculum(), TEMPLATES, {
    axis: (slug) => `/curriculum/${slug}`,
    lesson: (axisSlug, lessonSlug) => lessonHref({ slug: axisSlug }, { slug: lessonSlug }),
    template: templateHref,
  });

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold text-navy">لوحة الطالب</h1>
      <p className="mt-2 text-muted">تابع ما فتحته من دروس ودارات، وارجع إلى آخر ما عملت عليه.</p>
      <StudentDashboard catalog={catalog} />
    </section>
  );
}
