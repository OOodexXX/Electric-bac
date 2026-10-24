import type { Curriculum } from "@/lib/curriculum/types";
import type { LocalProgress, ProgressItem } from "./progress";

// ما تحتاجه اللوحة من المنهج والقوالب، في صيغة خفيفة تُمرَّر من الخادم إلى المتصفح
// (بدون دارات القوالب نفسها).
export type CatalogLesson = { id: string; title: string; session?: number; href: string; templates: string[] };
export type CatalogAxis = { id: string; order: number; title: string; href: string; lessons: CatalogLesson[] };
export type DashboardCatalog = {
  axes: CatalogAxis[];
  templates: Record<string, { title: string; href: string }>;
};

type TemplateRef = { slug: string; title: string; lessonSlugs: string[] };

// يُبنى على الخادم من getCurriculum() والقوالب. الروابط تُمرَّر كدوال حتى لا يعتمد هذا الملف
// على وحدة القوالب (وهي ثقيلة بدوائرها).
export function buildDashboardCatalog(
  curriculum: Curriculum,
  templates: TemplateRef[],
  links: {
    axis: (slug: string) => string;
    lesson: (axisSlug: string, lessonSlug: string) => string;
    template: (slug: string) => string;
  },
): DashboardCatalog {
  return {
    axes: curriculum.axes.map((axis) => ({
      id: axis.id,
      order: axis.order,
      title: axis.title,
      href: links.axis(axis.slug),
      lessons: axis.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        session: lesson.session,
        href: links.lesson(axis.slug, lesson.slug),
        templates: templates.filter((t) => t.lessonSlugs.includes(lesson.slug)).map((t) => t.slug),
      })),
    })),
    templates: Object.fromEntries(templates.map((t) => [t.slug, { title: t.title, href: links.template(t.slug) }])),
  };
}

export type AxisCoverage = {
  id: string;
  order: number;
  title: string;
  href: string;
  lessonsOpened: number;
  lessonsTotal: number;
  templatesOpened: number;
  templatesTotal: number;
};

export type ResolvedActivity = ProgressItem & { at: number; title: string; href: string; context: string };

export type DashboardSummary = {
  lessonsOpened: number;
  lessonsTotal: number;
  templatesOpened: number;
  templatesTotal: number;
  axes: AxisCoverage[];
  // الأحدث أولًا. العناصر التي لم تعد موجودة في المنهج أو القوالب تُتجاهل.
  recent: ResolvedActivity[];
};

export function summarizeProgress(progress: LocalProgress, catalog: DashboardCatalog, recentLimit = 10): DashboardSummary {
  const lessonsById = new Map<string, { lesson: CatalogLesson; axis: CatalogAxis }>();
  const axes = catalog.axes.map((axis): AxisCoverage => {
    // قالب قد يرتبط بدرسين في محورين: يُحسب في كل منهما.
    const templates = new Set<string>();
    for (const lesson of axis.lessons) {
      lessonsById.set(lesson.id, { lesson, axis });
      for (const slug of lesson.templates) if (catalog.templates[slug]) templates.add(slug);
    }
    return {
      id: axis.id,
      order: axis.order,
      title: axis.title,
      href: axis.href,
      lessonsOpened: axis.lessons.filter((l) => progress.lessons[l.id]).length,
      lessonsTotal: axis.lessons.length,
      templatesOpened: [...templates].filter((slug) => progress.templates[slug]).length,
      templatesTotal: templates.size,
    };
  });

  const templateSlugs = Object.keys(catalog.templates);
  const recent: ResolvedActivity[] = [];
  for (const entry of progress.recent) {
    if (recent.length >= recentLimit) break;
    if (entry.kind === "lesson") {
      const found = lessonsById.get(entry.id);
      if (!found) continue;
      const { lesson, axis } = found;
      const session = lesson.session ? `الحصة ${lesson.session} · ` : "";
      recent.push({ ...entry, title: lesson.title, href: lesson.href, context: `${session}المحور ${axis.order}: ${axis.title}` });
    } else {
      const template = catalog.templates[entry.id];
      if (!template) continue;
      recent.push({ ...entry, title: template.title, href: template.href, context: "دارة في المختبر" });
    }
  }

  return {
    lessonsOpened: [...lessonsById.keys()].filter((id) => progress.lessons[id]).length,
    lessonsTotal: lessonsById.size,
    templatesOpened: templateSlugs.filter((slug) => progress.templates[slug]).length,
    templatesTotal: templateSlugs.length,
    axes,
    recent,
  };
}
