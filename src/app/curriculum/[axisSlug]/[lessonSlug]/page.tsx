import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BidiText } from "@/components/BidiText";
import { LessonTabs } from "@/components/LessonTabs";
import { CircuitPreview } from "@/components/lab/CircuitPreview";
import { templateHref, templatesForLesson } from "@/lib/circuit/templates";
import { ProvisionalNotice } from "@/components/ProvisionalNotice";
import { RecordLessonVisit } from "@/components/RecordVisit";
import {
  getCurriculum,
  getLessonContext,
  LESSON_TABS,
  lessonHref,
  lessonLabel,
  type Lesson,
  type LessonContext,
  type LessonTabId,
} from "@/lib/curriculum";
import { getAxisExercises } from "@/lib/exercises";
import { getLessonContent, renderLessonMarkdown, type LessonContent, type LessonSection } from "@/lib/lessons";
import "katex/dist/katex.min.css";
import "./lesson-prose.css";

export async function generateStaticParams() {
  const { axes } = await getCurriculum();
  return axes.flatMap((axis) =>
    axis.lessons.map((lesson) => ({ axisSlug: axis.slug, lessonSlug: lesson.slug })),
  );
}

export async function generateMetadata(
  props: PageProps<"/curriculum/[axisSlug]/[lessonSlug]">,
): Promise<Metadata> {
  const { axisSlug, lessonSlug } = await props.params;
  const ctx = await getLessonContext(axisSlug, lessonSlug);
  return { title: ctx ? ctx.lesson.title : "درس غير موجود" };
}

type Params = PageProps<"/curriculum/[axisSlug]/[lessonSlug]">["params"];

// قراءة params تتم داخل <Suspense> حتى يبقى التنقل بين الدروس فوريًا (Next 16).
export default function LessonPage(props: PageProps<"/curriculum/[axisSlug]/[lessonSlug]">) {
  return (
    <article className="mx-auto w-full max-w-5xl px-4 py-10">
      <Suspense fallback={<LessonFallback />}>
        <LessonContent params={props.params} />
      </Suspense>
    </article>
  );
}

function LessonFallback() {
  return (
    <div aria-busy="true" className="animate-pulse">
      <p className="text-sm text-muted">جارٍ تحميل الدرس…</p>
      <div className="mt-4 h-9 w-2/3 rounded bg-surface" />
      <div className="mt-8 h-64 rounded-lg border border-line bg-white" />
    </div>
  );
}

async function LessonContent({ params }: { params: Params }) {
  const { axisSlug, lessonSlug } = await params;
  const ctx = await getLessonContext(axisSlug, lessonSlug);
  if (!ctx) notFound();

  const { version } = await getCurriculum();
  const { axis, lesson } = ctx;
  const content = getLessonContent(lesson.slug);
  const exerciseCount = getAxisExercises(axis.slug)?.exercises.filter((e) => e.lessonSlug === lesson.slug).length ?? 0;

  const tabs = LESSON_TABS.map((tab) => ({
    id: tab.id,
    label: tab.label,
    panel: <TabPanel tabId={tab.id} placeholder={tab.placeholder} ctx={ctx} section={content?.sections[tab.id]} />,
  }));

  return (
    <>
      <RecordLessonVisit lessonId={lesson.id} />
      <nav aria-label="مسار التنقل" className="flex flex-wrap gap-x-2 text-sm text-muted">
        <Link href="/curriculum" className="hover:text-electric">
          المنهج
        </Link>
        <span>/</span>
        <Link href={`/curriculum/${axis.slug}`} className="hover:text-electric">
          المحور {axis.order}: {axis.title}
        </Link>
      </nav>

      <header className="mt-4">
        <p className="text-sm font-semibold text-electric">
          {lessonLabel(lesson)}
          {lesson.section && !lesson.introductory && <span className="font-normal text-muted"> · {lesson.section}</span>}
        </p>
        <h1 className="mt-1 text-3xl font-bold text-navy">{lesson.title}</h1>
        {lesson.frenchTerm && (
          <p className="mt-1 text-muted">
            <span lang="fr" dir="ltr">
              {lesson.frenchTerm}
            </span>
          </p>
        )}
      </header>

      <div className="mt-6 grid gap-3">
        <ProvisionalNotice version={version} />
        {lesson.introductory && (
          <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm">
            <span className="font-semibold">درس تمهيدي:</span> أضافته المنصة لتسهيل البداية، وليس حصة من المخطط الزمني الرسمي
            2026/2027.
          </p>
        )}
        {content && <ContentNotice content={content} />}
      </div>

      <div className="mt-8 rounded-lg border border-line bg-white px-4 sm:px-6">
        <LessonTabs tabs={tabs} />
      </div>

      {exerciseCount > 0 && (
        <Link
          href={`/exercises#${lesson.slug}`}
          className="mt-4 flex items-center justify-between rounded-lg border border-line bg-surface p-4 hover:border-electric"
        >
          <span className="font-semibold">تمارين هذا الدرس ({exerciseCount})</span>
          <span className="text-electric">حلّ التمارين ←</span>
        </Link>
      )}

      <LessonPager ctx={ctx} />
    </>
  );
}

// حالة المحتوى ومصدره، فوق التبويبات.
function ContentNotice({ content }: { content: LessonContent }) {
  if (content.status === "published") return null;
  return (
    <p className="rounded-md border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
      <span className="font-semibold">{content.status === "review" ? "قيد المراجعة" : "مسودة — تحتاج مراجعة أستاذ"}.</span>{" "}
      <BidiText text={`المصدر: ${content.source}`} />
    </p>
  );
}

// قسم مكتوب من ملف الدرس. القسم الذي كتبه المساعد يظهر بتنبيه.
function SectionBody({ section }: { section: LessonSection }) {
  return (
    <>
      {section.assistantDraft && (
        <p className="mb-4 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-sm">
          كتب المساعد هذا القسم كمسودة، ويحتاج إلى مراجعة أستاذ قبل اعتماده.
        </p>
      )}
      <div className="lesson-prose" dangerouslySetInnerHTML={{ __html: renderLessonMarkdown(section.markdown) }} />
    </>
  );
}

function TabPanel({
  tabId,
  placeholder,
  ctx,
  section,
}: {
  tabId: LessonTabId;
  placeholder: string;
  ctx: LessonContext;
  section?: LessonSection;
}) {
  // دارة الدرس من مكتبة القوالب، تُفتح نسخة منها في المختبر. نص القسم (إن وُجد) يسبقها.
  if (tabId === "diagram") {
    const templates = templatesForLesson(ctx.lesson.slug);
    if (templates.length > 0) {
      return (
        <div className="grid gap-4">
          {section && (
            <div>
              <SectionBody section={section} />
            </div>
          )}
          {templates.map((t) => (
            <article key={t.slug} className="rounded-lg border border-line bg-surface p-4">
              <CircuitPreview circuit={t.circuit} className="max-h-64 w-full rounded-md bg-white" />
              <h3 className="mt-3 text-lg font-bold text-navy">{t.title}</h3>
              <p className="mt-1 text-muted">
                <BidiText text={t.summary} />
              </p>
              <div className="mt-2 space-y-1 text-sm">
                {t.explanation.map((p, i) => (
                  <p key={i}>
                    <BidiText text={p} />
                  </p>
                ))}
              </div>
              {t.status === "draft" && <p className="mt-2 text-xs text-muted">شرح مبدئي — يحتاج إلى مراجعة أستاذ.</p>}
              <Link
                href={templateHref(t.slug)}
                className="mt-3 inline-block rounded-md bg-electric px-4 py-2 font-semibold text-white hover:opacity-90"
              >
                افتح في المختبر وجرّب ←
              </Link>
            </article>
          ))}
        </div>
      );
    }
  }

  if (section && tabId !== "related") return <SectionBody section={section} />;

  // دون محتوى مكتوب: هذان التبويبان يعرضان بيانات المنهج الموجودة.
  if (tabId === "glossary" && ctx.lesson.frenchTerm) {
    return (
      <>
        <dl className="grid gap-1 sm:grid-cols-[auto_1fr] sm:gap-x-6">
          <dt className="font-semibold">{ctx.lesson.title}</dt>
          <dd lang="fr" dir="ltr" className="text-end text-muted sm:text-start">
            {ctx.lesson.frenchTerm}
          </dd>
        </dl>
        <EmptyNote text="التعريف المبسط وبقية مصطلحات الدرس لم تُكتب بعد." />
      </>
    );
  }

  if (tabId === "related") {
    const siblings = [ctx.previous, ctx.next].filter((l): l is Lesson => Boolean(l));
    return (
      <>
        {siblings.length > 0 && (
          <ul className="grid gap-2">
            {siblings.map((l) => (
              <li key={l.id}>
                <Link href={lessonHref(ctx.axis, l)} className="text-electric hover:underline">
                  {l === ctx.previous ? "الدرس السابق" : "الدرس التالي"}: {l.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {section ? (
          <div className="mt-6">
            <SectionBody section={section} />
          </div>
        ) : (
          <EmptyNote text="الروابط مع دروس المحاور الأخرى لم تُحدد بعد." />
        )}
      </>
    );
  }

  return (
    <div className="rounded-md border border-dashed border-line bg-surface p-6 text-center">
      <p className="font-semibold">هذا القسم لم يُكتب بعد.</p>
      <p className="mt-1 text-sm text-muted">{placeholder}</p>
    </div>
  );
}

function EmptyNote({ text }: { text: string }) {
  return <p className="mt-4 text-sm text-muted">{text}</p>;
}

function LessonPager({ ctx }: { ctx: LessonContext }) {
  const { axis, previous, next } = ctx;
  return (
    <nav aria-label="التنقل بين الدروس" className="mt-8 grid gap-3 sm:grid-cols-2">
      {previous ? (
        <Link
          href={lessonHref(axis, previous)}
          className="rounded-lg border border-line bg-white p-4 hover:border-electric"
        >
          <span className="text-sm text-muted">→ الدرس السابق</span>
          <span className="mt-1 block font-semibold">{previous.title}</span>
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link
          href={lessonHref(axis, next)}
          className="rounded-lg border border-line bg-white p-4 text-end hover:border-electric"
        >
          <span className="text-sm text-muted">الدرس التالي ←</span>
          <span className="mt-1 block font-semibold">{next.title}</span>
        </Link>
      )}
    </nav>
  );
}
