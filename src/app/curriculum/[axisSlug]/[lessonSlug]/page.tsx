import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BidiText } from "@/components/BidiText";
import { Icon } from "@/components/icons";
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
    <article className="mx-auto w-full max-w-5xl px-4 py-10 sm:py-12">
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
      <div className="mt-4 h-9 w-2/3 rounded-lg bg-line/60" />
      <div className="card mt-8 h-64" />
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
      <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <Link href="/curriculum" className="hover:text-electric">
          المنهج
        </Link>
        <span aria-hidden>‹</span>
        <Link href={`/curriculum/${axis.slug}`} className="hover:text-electric">
          المحور {axis.order}: {axis.title}
        </Link>
      </nav>

      <header className="mt-4">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="chip bg-electric-soft text-heading">{lessonLabel(lesson)}</span>
          {lesson.section && !lesson.introductory && <span className="text-muted">{lesson.section}</span>}
          {lesson.hours && <span className="text-muted">· {lesson.hours} سا</span>}
        </p>
        <h1 className="mt-3 text-3xl font-bold leading-snug text-heading sm:text-4xl sm:leading-snug">{lesson.title}</h1>
        {lesson.frenchTerm && (
          <p className="mt-2 text-muted">
            <span lang="fr" dir="ltr" className="font-medium">
              {lesson.frenchTerm}
            </span>
          </p>
        )}
      </header>

      <div className="mt-6 grid gap-3">
        <ProvisionalNotice version={version} />
        {lesson.introductory && (
          <p className="card px-4 py-3 text-sm">
            <span className="font-semibold text-heading">درس تمهيدي:</span> أضافته المنصة لتسهيل البداية، وليس حصة من المخطط الزمني الرسمي
            2026/2027.
          </p>
        )}
        {content && <ContentNotice content={content} />}
      </div>

      <div className="card mt-8 px-4 sm:px-8">
        <LessonTabs tabs={tabs} />
      </div>

      {exerciseCount > 0 && (
        <Link
          href={`/exercises#${lesson.slug}`}
          className="card-link group mt-4 flex items-center justify-between gap-3 p-4"
        >
          <span className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-electric-soft text-electric">
              <Icon name="exercises" className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-semibold text-heading">تمارين هذا الدرس ({exerciseCount})</span>
              <span className="block text-sm text-muted">مع حلول مفصلة خطوة بخطوة</span>
            </span>
          </span>
          <span className="flex items-center gap-1.5 font-semibold text-electric">
            حلّ التمارين
            <Icon name="arrow" className="h-4 w-4" />
          </span>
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
    <p className="notice-warn px-4 py-3 text-sm">
      <span className="font-semibold text-heading">{content.status === "review" ? "قيد المراجعة" : "مسودة — تحتاج مراجعة أستاذ"}.</span>{" "}
      <BidiText text={`المصدر: ${content.source}`} />
    </p>
  );
}

// قسم مكتوب من ملف الدرس. القسم الذي كتبه المساعد يظهر بتنبيه.
function SectionBody({ section }: { section: LessonSection }) {
  return (
    <>
      {section.assistantDraft && (
        <p className="notice-warn mb-5 px-3 py-2 text-sm">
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
            <article key={t.slug} className="overflow-hidden rounded-xl border border-line bg-surface">
              <div data-theme="light" className="border-b border-line bg-white p-3">
                <CircuitPreview circuit={t.circuit} className="max-h-64 w-full" />
              </div>
              <div className="p-4 sm:p-5">
                <h3 className="text-lg font-bold text-heading">{t.title}</h3>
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
                <Link href={templateHref(t.slug)} className="btn btn-primary mt-4">
                  <Icon name="lab" className="h-4 w-4" />
                  افتح في المختبر وجرّب
                </Link>
              </div>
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
          <dt className="font-semibold text-heading">{ctx.lesson.title}</dt>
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
    <div className="rounded-xl border border-dashed border-line bg-surface p-8 text-center">
      <p className="font-semibold text-heading">هذا القسم لم يُكتب بعد.</p>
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
        <Link href={lessonHref(axis, previous)} className="card-link group p-4">
          <span className="flex items-center gap-1.5 text-sm text-muted">
            <Icon name="arrowBack" className="h-4 w-4" />
            الدرس السابق
          </span>
          <span className="mt-1 block font-semibold text-heading">{previous.title}</span>
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link href={lessonHref(axis, next)} className="card-link group p-4 text-end">
          <span className="flex items-center justify-end gap-1.5 text-sm text-muted">
            الدرس التالي
            <Icon name="arrow" className="h-4 w-4" />
          </span>
          <span className="mt-1 block font-semibold text-heading">{next.title}</span>
        </Link>
      )}
    </nav>
  );
}
