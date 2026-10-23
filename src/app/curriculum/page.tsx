import type { Metadata } from "next";
import Link from "next/link";
import { ProvisionalNotice } from "@/components/ProvisionalNotice";
import { lessonCountLabel } from "@/lib/arabic";
import { getCurriculum } from "@/lib/curriculum";

export const metadata: Metadata = { title: "المنهج" };

export default async function CurriculumPage() {
  const { version, axes } = await getCurriculum();

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-10">
      <h1 className="text-3xl font-bold text-navy">المنهج</h1>
      <p className="mt-2 text-muted">
        {version.schoolYear} · {version.stream}
      </p>

      <div className="mt-6">
        <ProvisionalNotice version={version} />
        {!version.provisional && <p className="text-sm text-muted">المرجع: {version.sourceNote}</p>}
      </div>

      <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {axes.map((axis) => (
          <li key={axis.id}>
            <Link
              href={`/curriculum/${axis.slug}`}
              className="flex h-full flex-col rounded-lg border border-line bg-white p-5 transition-colors hover:border-electric"
            >
              <span className="text-sm font-semibold text-electric">المحور {axis.order}</span>
              <h2 className="mt-1 text-lg font-bold leading-snug">{axis.title}</h2>
              {axis.period && (
                <p className="mt-1 text-sm text-muted">
                  {axis.period}
                  {axis.hours && ` · ${axis.hours} ساعة`}
                </p>
              )}
              <p className="mt-auto pt-4 text-sm text-muted">
                {lessonCountLabel(axis.lessons.length)}
              </p>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
