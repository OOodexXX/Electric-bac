import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icons";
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
    <section className="mx-auto w-full max-w-4xl px-4 py-10 sm:py-12">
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
      <div className="mt-3 h-9 w-1/2 rounded-lg bg-line/60" />
      <div className="mt-8 grid gap-3">
        <div className="card h-20" />
        <div className="card h-20" />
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
      <nav aria-label="مسار التنقل" className="flex items-center gap-2 text-sm text-muted">
        <Link href="/curriculum" className="hover:text-electric">
          المنهج
        </Link>
        <span aria-hidden>‹</span>
        <span aria-current="page">المحور {axis.order}</span>
      </nav>

      <header className="mt-4 flex items-start gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-navy text-2xl font-bold text-cyan-300 shadow-[0_8px_20px_-10px_rgb(11_29_58/0.6)]">
          {axis.order}
        </span>
        <div>
          <h1 className="text-3xl font-bold leading-snug text-heading">{axis.title}</h1>
          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {axis.period && <span>فترة الدراسة: {axis.period}</span>}
            {axis.hours && <span>الحجم الساعي: {axis.hours} ساعة</span>}
            <span>{lessonCountLabel(axis.lessons.length)}</span>
          </p>
        </div>
      </header>

      <div className="mt-6">
        <ProvisionalNotice version={version} />
      </div>

      <h2 className="mt-10 text-xl font-bold text-heading">الدروس</h2>

      {axis.lessons.length === 0 ? (
        <p className="card mt-4 p-5 text-muted">
          لا توجد دروس في هذا المحور بعد. ستُضاف بعد مراجعة التوزيع السنوي الرسمي.
        </p>
      ) : (
        groupBySection(axis.lessons).map(({ section, lessons }) => (
          <section key={section ?? "_"} className="mt-6">
            {section && (
              <h3 className="mb-3 flex items-center gap-2 text-lg font-bold text-heading">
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
                    className="card-link group flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-sm text-muted">
                        <span className="font-semibold text-electric">{lessonLabel(lesson)}</span>
                        {lesson.hours && ` · ${lesson.hours} سا`}
                      </span>
                      <h4 className="mt-0.5 font-semibold text-heading">{lesson.title}</h4>
                      {lesson.frenchTerm && (
                        <p className="text-sm text-muted">
                          <span lang="fr" dir="ltr">
                            {lesson.frenchTerm}
                          </span>
                        </p>
                      )}
                    </div>
                    <span className="flex flex-wrap items-center gap-1.5">
                      {templatesForLesson(lesson.slug).length > 0 && (
                        <span className="chip bg-electric-soft text-heading">
                          <Icon name="circuit" className="h-3.5 w-3.5" />
                          دارة تفاعلية
                        </span>
                      )}
                      <ContentBadge slug={lesson.slug} />
                      <Icon name="arrow" className="ms-1 hidden h-4 w-4 text-muted transition-colors group-hover:text-electric sm:block" />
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
  if (!content) return <span className="chip border border-line font-normal text-muted">محتوى الدرس لم يُكتب بعد</span>;
  if (content.status === "published") return <span className="chip bg-ok-soft text-ok">الدرس متاح</span>;
  return <span className="chip bg-warn-soft text-ink">مسودة الدرس متاحة</span>;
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
