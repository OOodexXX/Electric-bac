import type { Metadata } from "next";
import Link from "next/link";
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
    <section className="mx-auto w-full max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold text-navy">{item.label}</h1>
      <p className="mt-3 text-lg text-muted">
        حاول حل التمرين وحدك أولًا، ثم افتح «الحل المفصل» لتقارن خطواتك. النجوم تدل على الصعوبة: ★ الأسهل و ★★★★ الأصعب.
      </p>

      {withExercises.length === 0 && (
        <p className="mt-8 rounded-md border border-dashed border-line bg-surface p-6 text-center">لا توجد تمارين بعد.</p>
      )}

      {withExercises.map(({ axis, file }) => {
        const byLesson = axis.lessons
          .map((lesson) => ({ lesson, items: file!.exercises.filter((e) => e.lessonSlug === lesson.slug) }))
          .filter((g) => g.items.length > 0);
        return (
          <div key={axis.id} className="mt-10">
            <h2 className="text-2xl font-bold text-navy">
              المحور {axis.order}: {axis.title}
            </h2>
            {file!.status !== "published" && (
              <p className="mt-3 rounded-md border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
                <span className="font-semibold">مسودة — تحتاج مراجعة أستاذ.</span> <BidiText text={`المصدر: ${file!.source}`} />
              </p>
            )}

            <nav aria-label="دروس المحور" className="mt-4 flex flex-wrap gap-2 text-sm">
              {byLesson.map(({ lesson, items }) => (
                <a key={lesson.id} href={`#${lesson.slug}`} className="rounded-full border border-line px-3 py-1 hover:border-electric">
                  {lessonLabel(lesson)} ({items.length})
                </a>
              ))}
            </nav>

            {byLesson.map(({ lesson, items }) => (
              <section key={lesson.id} id={lesson.slug} className="mt-8 scroll-mt-20">
                <h3 className="text-xl font-bold text-navy">
                  {lessonLabel(lesson)}: {lesson.title}
                </h3>
                <Link href={lessonHref(axis, lesson)} className="text-sm text-electric hover:underline">
                  راجع الدرس ←
                </Link>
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
    <article id={exercise.id} className="rounded-lg border border-line bg-white p-4 sm:p-6">
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <h4 className="text-lg font-bold">
          تمرين {number}: {exercise.title}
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
      className="text-lg leading-none tracking-wide"
    >
      <span style={{ color: "#f59e0b" }}>{"★".repeat(level)}</span>
      <span className="text-line">{"★".repeat(MAX_STARS - level)}</span>
    </span>
  );
}
