import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProvisionalNotice } from "@/components/ProvisionalNotice";
import { getAxisBySlug, getCurriculum, lessonHref } from "@/lib/curriculum";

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

export default async function AxisPage(props: PageProps<"/curriculum/[axisSlug]">) {
  const { axisSlug } = await props.params;
  const axis = await getAxisBySlug(axisSlug);
  if (!axis) notFound();

  const { version } = await getCurriculum();

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-10">
      <nav aria-label="مسار التنقل" className="text-sm text-muted">
        <Link href="/curriculum" className="hover:text-electric">
          المنهج
        </Link>
        <span className="mx-2">/</span>
        <span>المحور {axis.order}</span>
      </nav>

      <h1 className="mt-3 text-3xl font-bold text-navy">{axis.title}</h1>

      <div className="mt-6">
        <ProvisionalNotice version={version} />
      </div>

      <h2 className="mt-8 text-xl font-bold">الدروس</h2>

      {axis.lessons.length === 0 ? (
        <p className="mt-4 rounded-lg border border-line bg-white p-5 text-muted">
          لا توجد دروس في هذا المحور بعد. ستُضاف بعد مراجعة التوزيع السنوي الرسمي.
        </p>
      ) : (
        <ol className="mt-4 grid gap-3">
          {axis.lessons.map((lesson) => (
            <li key={lesson.id}>
              <Link
                href={lessonHref(axis, lesson)}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white p-4 transition-colors hover:border-electric"
              >
                <div>
                  <span className="text-sm text-muted">الدرس {lesson.order}</span>
                  <h3 className="font-semibold">{lesson.title}</h3>
                  {lesson.frenchTerm && (
                    <p className="text-sm text-muted">
                      <span lang="fr" dir="ltr">
                        {lesson.frenchTerm}
                      </span>
                    </p>
                  )}
                </div>
                <span className="rounded-full bg-surface px-3 py-1 text-xs text-muted">
                  محتوى الدرس لم يُكتب بعد
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
