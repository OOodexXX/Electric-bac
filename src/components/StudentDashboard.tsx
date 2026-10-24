"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatWhen, type LocalProgress } from "@/lib/progress/progress";
import { progressStore } from "@/lib/progress/store";
import { summarizeProgress, type DashboardCatalog, type ResolvedActivity } from "@/lib/progress/summary";

// لوحة الطالب، المرحلة الأولى: التقدم محفوظ في هذا المتصفح فقط (لا حسابات بعد).
// «فتح» درس لا يعني إتقانه، فلا نستعمل كلمات مثل «أكملت» أو «أتقنت».
export function StudentDashboard({ catalog }: { catalog: DashboardCatalog }) {
  const [progress, setProgress] = useState<LocalProgress | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- التقدم محفوظ في المتصفح فقط
    setProgress(progressStore.load());
    setNow(Date.now());
  }, []);

  const clear = () => {
    if (!window.confirm("مسح كل تقدمك المحفوظ في هذا المتصفح؟ لا يمكن التراجع عن ذلك.")) return;
    progressStore.clear();
    setProgress(progressStore.load());
  };

  return (
    <>
      <div className="mt-6 rounded-lg border border-warn/40 bg-warn-soft p-4 text-sm">
        <p className="font-semibold">تقدمك محفوظ في هذا المتصفح فقط.</p>
        <p className="mt-1 text-muted">
          لا توجد حسابات بعد: إذا غيّرت الجهاز أو المتصفح أو مسحت بياناته فلن يظهر تقدمك. فتح درس لا يعني أنك
          أتقنته؛ قياس الفهم يأتي مع بنك التمارين.
        </p>
      </div>

      {progress === null ? (
        <div aria-busy="true" className="mt-8 animate-pulse">
          <p className="text-sm text-muted">جارٍ تحميل تقدمك…</p>
          <div className="mt-4 h-28 rounded-lg border border-line bg-white" />
        </div>
      ) : (
        <Content catalog={catalog} progress={progress} now={now} onClear={clear} />
      )}
    </>
  );
}

function Content({
  catalog,
  progress,
  now,
  onClear,
}: {
  catalog: DashboardCatalog;
  progress: LocalProgress;
  now: number;
  onClear: () => void;
}) {
  const summary = summarizeProgress(progress, catalog);
  const [last] = summary.recent;

  return (
    <>
      <section aria-labelledby="resume" className="mt-8 rounded-lg border border-line bg-white p-5">
        <h2 id="resume" className="text-xl font-bold text-navy">
          تابع تعلمك
        </h2>
        {last ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted">
                آخر ما فتحته ({formatWhen(last.at, now)}) · {last.context}
              </p>
              <p className="mt-1 text-lg font-semibold">{last.title}</p>
            </div>
            <Link
              href={last.href}
              className="rounded-md bg-electric px-4 py-2 font-semibold text-white hover:opacity-90"
            >
              {last.kind === "lesson" ? "ارجع إلى الدرس ←" : "افتح الدارة في المختبر ←"}
            </Link>
          </div>
        ) : (
          <div className="mt-3">
            <p className="text-muted">لم تفتح أي درس أو دارة بعد. ابدأ من المنهج أو جرّب دارة في المختبر.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Link href="/curriculum" className="rounded-md bg-navy px-4 py-2 text-white hover:bg-navy-soft">
                تصفّح المنهج
              </Link>
              <Link href="/lab" className="rounded-md border border-line px-4 py-2 hover:border-electric">
                ادخل المختبر
              </Link>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="coverage" className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="coverage" className="text-xl font-bold text-navy">
            ما فتحته من المنهج
          </h2>
          <p className="text-sm text-muted">
            الدروس: {summary.lessonsOpened} / {summary.lessonsTotal} · الدارات: {summary.templatesOpened} /{" "}
            {summary.templatesTotal}
          </p>
        </div>
        <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {summary.axes.map((axis) => (
            <li key={axis.id}>
              <Link
                href={axis.href}
                className="flex h-full flex-col rounded-lg border border-line bg-white p-4 transition-colors hover:border-electric"
              >
                <span className="text-sm font-semibold text-electric">المحور {axis.order}</span>
                <span className="mt-1 font-bold leading-snug">{axis.title}</span>
                <span className="mt-auto pt-4">
                  <Bar
                    value={axis.lessonsOpened}
                    total={axis.lessonsTotal}
                    label={`الدروس المفتوحة في المحور ${axis.order}`}
                  />
                  <span className="mt-2 flex justify-between text-sm text-muted">
                    <span>
                      الدروس: {axis.lessonsOpened} / {axis.lessonsTotal}
                    </span>
                    {axis.templatesTotal > 0 && (
                      <span>
                        الدارات: {axis.templatesOpened} / {axis.templatesTotal}
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="recent" className="mt-8">
        <h2 id="recent" className="text-xl font-bold text-navy">
          النشاط الأخير
        </h2>
        {summary.recent.length === 0 ? (
          <p className="mt-3 text-muted">لا يوجد نشاط بعد.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-white">
            {summary.recent.map((a) => (
              <ActivityRow key={`${a.kind}:${a.id}`} activity={a} now={now} />
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8 rounded-lg border border-dashed border-line bg-white p-5">
        <h2 className="font-bold">لم تُبنَ بعد</h2>
        <p className="mt-1 text-sm text-muted">
          «خطة المراجعة» و«نقاط تحتاج إلى تحسين» و«تحدي اليوم» تعتمد على بنك التمارين وتصحيحه، وستُضاف معه.
        </p>
      </section>

      {summary.recent.length > 0 && (
        <button
          type="button"
          onClick={onClear}
          className="mt-8 rounded-md border border-warn/60 px-4 py-2 text-sm text-warn hover:bg-warn-soft"
        >
          مسح تقدمي من هذا المتصفح
        </button>
      )}
    </>
  );
}

function ActivityRow({ activity, now }: { activity: ResolvedActivity; now: number }) {
  return (
    <li>
      <Link href={activity.href} className="flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-surface">
        <span>
          <span className="block font-semibold">{activity.title}</span>
          <span className="block text-sm text-muted">{activity.context}</span>
        </span>
        <span className="flex items-center gap-2 text-sm text-muted">
          <span className="rounded-full bg-surface px-2 py-0.5 text-xs">
            {activity.kind === "lesson" ? "درس" : "دارة"}
          </span>
          {formatWhen(activity.at, now)}
        </span>
      </Link>
    </li>
  );
}

function Bar({ value, total, label }: { value: number; total: number; label: string }) {
  const percent = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
      className="block h-2 overflow-hidden rounded-full bg-surface"
    >
      <span className="block h-full rounded-full bg-electric" style={{ width: `${percent}%` }} />
    </span>
  );
}
