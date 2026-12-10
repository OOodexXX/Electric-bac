import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/PageHeader";
import { SectionStatusChip } from "@/components/SectionStatusChip";
import { BidiText } from "@/components/BidiText";
import { getCurriculum, lessonHref, lessonLabel } from "@/lib/curriculum";
import { getAxisExercises, MAX_STARS, type Exercise } from "@/lib/exercises";
import { renderLessonMarkdown } from "@/lib/lessons";
import { getNavItem } from "@/lib/navigation";
import "katex/dist/katex.min.css";
import "../curriculum/[axisSlug]/[lessonSlug]/lesson-prose.css";

export const metadata: Metadata = { title: getNavItem("/exercises").label };


// بنك التمارين: تمارين كل محور مجمّعة حسب الدرس، والحل مخفي داخل <details> حتى يطلبه الطالب.
// التصحيح الآلي والفلاتر وحفظ المحاولات تأتي لاحقًا (القسم 10 في docs/spec.md).
export default async function ExercisesPage() {
  const item = getNavItem("/exercises");
  const { axes } = await getCurriculum();
  const withExercises = axes
    .map((axis) => ({ axis, file: getAxisExercises(axis.slug) }))
    .filter((a) => a.file && a.file.exercises.length > 0);

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-10 sm:py-12">
      <PageHeader
        eyebrow="بنك التمارين"
        title={item.label}
        description="حاول حل التمرين وحدك أولًا، ثم افتح «الحل المفصل» لتقارن خطواتك. النجوم تدل على الصعوبة: ★ الأسهل و ★★★★ الأصعب."
      >
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted">
          <SectionStatusChip status={item.status} />
          {item.pending && <span>لم يُبنَ بعد: {item.pending}</span>}
        </p>
      </PageHeader>

      {withExercises.length === 0 && (
        <p className="rounded-xl border border-dashed border-line bg-card p-8 text-center text-muted">لا توجد تمارين بعد.</p>
      )}

      {withExercises.map(({ axis, file }) => {
        const byLesson = axis.lessons
          .map((lesson) => ({ lesson, items: file!.exercises.filter((e) => e.lessonSlug === lesson.slug) }))
          .filter((g) => g.items.length > 0);
        return (
          <div key={axis.id} className="mt-10 first-of-type:mt-0">
            <p className="eyebrow">المحور {axis.order}</p>
            <h2 className="mt-0.5 text-2xl font-bold text-heading">{axis.title}</h2>
            {file!.status !== "published" && (
              <p className="notice-warn mt-4 px-4 py-3 text-sm">
                <span className="font-semibold text-heading">مسودة — تحتاج مراجعة أستاذ.</span> <BidiText text={`المصدر: ${file!.source}`} />
              </p>
            )}

            <nav
              aria-label="دروس المحور"
              className="sticky top-16 z-10 -mx-4 mt-4 flex gap-2 overflow-x-auto border-b border-line bg-surface/90 px-4 py-3 text-sm backdrop-blur"
            >
              {byLesson.map(({ lesson, items }) => (
                <a
                  key={lesson.id}
                  href={`#${lesson.slug}`}
                  className="shrink-0 whitespace-nowrap rounded-full border border-line bg-card px-3 py-1 transition-colors hover:border-electric hover:text-heading"
                >
                  {lessonLabel(lesson)} <span className="text-muted">({items.length})</span>
                </a>
              ))}
            </nav>

            {byLesson.map(({ lesson, items }) => (
              <section key={lesson.id} id={lesson.slug} className="mt-10 scroll-mt-32">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h3 className="text-xl font-bold text-heading">
                    <span className="text-electric">{lessonLabel(lesson)}:</span> {lesson.title}
                  </h3>
                  <Link
                    href={lessonHref(axis, lesson)}
                    className="flex items-center gap-1 text-sm font-semibold text-electric hover:underline"
                  >
                    راجع الدرس
                    <Icon name="arrow" className="h-4 w-4" />
                  </Link>
                </div>
                <div className="mt-4 grid gap-4">
                  {items.map((e, i) => (
                    <ExerciseCard key={e.id} exercise={e} number={i + 1} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        );
      })}
    </section>
  );
}

function ExerciseCard({ exercise, number }: { exercise: Exercise; number: number }) {
  return (
    <article id={exercise.id} className="card scroll-mt-32 p-4 sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <h4 className="flex items-center gap-3 text-lg font-bold text-heading">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-sm text-cyan-300">
            {number}
          </span>
          {exercise.title}
        </h4>
        <Stars level={exercise.level} />
      </header>
      <div className="lesson-prose" dangerouslySetInnerHTML={{ __html: renderLessonMarkdown(exercise.markdown) }} />
    </article>
  );
}

// الصعوبة بالنجوم: من ★ (الأسهل) إلى ★★★★ (الأصعب).
function Stars({ level }: { level: number }) {
  return (
    <span
      role="img"
      aria-label={`الصعوبة: ${level} من ${MAX_STARS}`}
      title={`الصعوبة: ${level} من ${MAX_STARS}`}
      className="rounded-full bg-surface px-2.5 py-1 text-base leading-none tracking-wide"
    >
      <span className="text-amber-500">{"★".repeat(level)}</span>
      <span className="text-line">{"★".repeat(MAX_STARS - level)}</span>
    </span>
  );
}
