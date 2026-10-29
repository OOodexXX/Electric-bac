import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProvisionalNotice } from "@/components/ProvisionalNotice";
import { lessonCountLabel } from "@/lib/arabic";
import { templatesForLesson } from "@/lib/circuit/templates";
import { getAxisBySlug, getCurriculum, lessonHref, lessonLabel, type Lesson } from "@/lib/curriculum";
import { getLessonContent } from "@/lib/lessons";

export async function generateStaticParams() {
  const { axes } = await getCurriculum();
  return axes.map((axis) => ({ axisSlug: axis.slug }));
}

export async function generateMetadata(
  props: PageProps<"/curriculum/[axisSlug]">,
): Promise<Metadata> {
  const { axisSlug } = await props.params;
  const axis = await getAxisBySlug(axisSlug);
  return { title: axis ? axis.title : "محور غير موجود" };
}

type Params = PageProps<"/curriculum/[axisSlug]">["params"];

// قراءة params تتم داخل <Suspense> حتى يبقى التنقل بين المحاور فوريًا (Next 16).
export default function AxisPage(props: PageProps<"/curriculum/[axisSlug]">) {
  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-10">
      <Suspense fallback={<AxisFallback />}>
        <AxisContent params={props.params} />
      </Suspense>
    </section>
  );
}

function AxisFallback() {
  return (
    <div aria-busy="true" className="animate-pulse">
      <p className="text-sm text-muted">جارٍ تحميل المحور…</p>
      <div className="mt-3 h-9 w-1/2 rounded bg-surface" />
      <div className="mt-8 grid gap-3">
        <div className="h-20 rounded-lg border border-line bg-white" />
        <div className="h-20 rounded-lg border border-line bg-white" />
      </div>
    </div>
  );
}

async function AxisContent({ params }: { params: Params }) {
  const { axisSlug } = await params;
  const axis = await getAxisBySlug(axisSlug);
  if (!axis) notFound();

  const { version } = await getCurriculum();

  return (
    <>
      <nav aria-label="مسار التنقل" className="text-sm text-muted">
        <Link href="/curriculum" className="hover:text-electric">
          المنهج
        </Link>
        <span className="mx-2">/</span>
        <span>المحور {axis.order}</span>
      </nav>

      <h1 className="mt-3 text-3xl font-bold text-navy">{axis.title}</h1>
      {axis.period && (
        <p className="mt-1 text-muted">
          فترة الدراسة: {axis.period}
          {axis.hours && ` · الحجم الساعي: ${axis.hours} ساعة`}
        </p>
      )}

      <div className="mt-6">
        <ProvisionalNotice version={version} />
      </div>

      <h2 className="mt-8 text-xl font-bold">الدروس</h2>

      {axis.lessons.length === 0 ? (
        <p className="mt-4 rounded-lg border border-line bg-white p-5 text-muted">
          لا توجد دروس في هذا المحور بعد. ستُضاف بعد مراجعة التوزيع السنوي الرسمي.
        </p>
      ) : (
        groupBySection(axis.lessons).map(({ section, lessons }) => (
          <section key={section ?? "_"} className="mt-6">
            {section && (
              <h3 className="mb-3 flex items-center gap-2 text-lg font-bold text-navy">
                <span aria-hidden className="h-5 w-1 rounded bg-electric" />
                {section}
                <span className="text-sm font-normal text-muted">({lessonCountLabel(lessons.length)})</span>
              </h3>
            )}
            <ol className="grid gap-3">
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    href={lessonHref(axis, lesson)}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white p-4 transition-colors hover:border-electric"
                  >
                    <div>
                      <span className="text-sm text-muted">
                        {lessonLabel(lesson)}
                        {lesson.hours && ` · ${lesson.hours} سا`}
                      </span>
                      <h4 className="font-semibold">{lesson.title}</h4>
                      {lesson.frenchTerm && (
                        <p className="text-sm text-muted">
                          <span lang="fr" dir="ltr">
                            {lesson.frenchTerm}
                          </span>
                        </p>
                      )}
                    </div>
                    <span className="flex flex-wrap gap-1.5">
                      {templatesForLesson(lesson.slug).length > 0 && (
                        <span className="rounded-full bg-electric-soft px-3 py-1 text-xs font-semibold text-navy">
                          دارة تفاعلية
                        </span>
                      )}
                      <ContentBadge slug={lesson.slug} />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))
      )}
    </>
  );
}

function ContentBadge({ slug }: { slug: string }) {
  const content = getLessonContent(slug);
  if (!content) return <span className="rounded-full bg-surface px-3 py-1 text-xs text-muted">محتوى الدرس لم يُكتب بعد</span>;
  if (content.status === "published") return <span className="rounded-full bg-ok-soft px-3 py-1 text-xs font-semibold text-ok">الدرس متاح</span>;
  return <span className="rounded-full bg-warn-soft px-3 py-1 text-xs font-semibold text-ink">مسودة الدرس متاحة</span>;
}

// يحافظ على ترتيب الأقسام كما تظهر في الدروس المرتبة.
function groupBySection(lessons: Lesson[]): { section?: string; lessons: Lesson[] }[] {
  const groups: { section?: string; lessons: Lesson[] }[] = [];
  for (const lesson of lessons) {
    const last = groups[groups.length - 1];
    if (last && last.section === lesson.section) last.lessons.push(lesson);
    else groups.push({ section: lesson.section, lessons: [lesson] });
  }
  return groups;
}
