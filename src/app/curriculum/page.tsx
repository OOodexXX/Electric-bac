import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/PageHeader";
import { ProvisionalNotice } from "@/components/ProvisionalNotice";
import { lessonCountLabel } from "@/lib/arabic";
import { getCurriculum } from "@/lib/curriculum";

export const metadata: Metadata = { title: "المنهج" };

export default async function CurriculumPage() {
  const { version, axes } = await getCurriculum();

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:py-12">
      <PageHeader eyebrow={`${version.schoolYear} · ${version.stream}`} title="المنهج">
        <div className="mt-6 max-w-3xl">
          <ProvisionalNotice version={version} />
          {!version.provisional && <p className="text-sm text-muted">المرجع: {version.sourceNote}</p>}
        </div>
      </PageHeader>

      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {axes.map((axis) => (
          <li key={axis.id}>
            <Link href={`/curriculum/${axis.slug}`} className="card-link group flex h-full flex-col p-5">
              <span className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-electric-soft text-lg font-bold text-heading">
                  {axis.order}
                </span>
                <Icon
                  name="arrow"
                  className="h-5 w-5 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                />
              </span>
              <span className="eyebrow mt-4">المحور {axis.order}</span>
              <h2 className="mt-0.5 text-lg font-bold leading-snug text-heading">{axis.title}</h2>
              {axis.period && (
                <p className="mt-1.5 text-sm text-muted">
                  {axis.period}
                  {axis.hours && ` · ${axis.hours} ساعة`}
                </p>
              )}
              <span className="mt-auto block pt-4">
                <span className="flex items-center gap-1.5 border-t border-line pt-3 text-sm font-medium text-muted">
                  <Icon name="curriculum" className="h-4 w-4" />
                  {lessonCountLabel(axis.lessons.length)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
