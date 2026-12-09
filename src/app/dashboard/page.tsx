import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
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
    <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:py-12">
      <PageHeader
        title="لوحة الطالب"
        description="تابع ما فتحته من دروس ودارات، وارجع إلى آخر ما عملت عليه."
      />
      <StudentDashboard catalog={catalog} />
    </section>
  );
}
