"use client";

import Link from "next/link";
import { BidiText } from "@/components/BidiText";
import type { CircuitTemplate } from "@/lib/circuit/templates";

export type LessonLink = { title: string; href: string; session?: number };

// شرح القالب المفتوح حاليًا في المختبر.
export function TemplateInfo({
  template,
  lessons,
  onClose,
}: {
  template: CircuitTemplate;
  lessons: Record<string, LessonLink>;
  onClose: () => void;
}) {
  const linked = template.lessonSlugs.map((s) => lessons[s]).filter(Boolean);
  return (
    <section aria-label="شرح الدارة" className="mb-4 rounded-md border border-electric/40 bg-electric-soft/40 p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-bold text-navy">{template.title}</h2>
        <button type="button" onClick={onClose} aria-label="إخفاء الشرح" className="text-muted hover:text-ink">
          ✕
        </button>
      </div>
      {template.status === "draft" && (
        <p className="mt-1 text-[11px] text-muted">شرح مبدئي — يحتاج إلى مراجعة أستاذ.</p>
      )}
      <div className="mt-2 space-y-2 text-ink">
        {template.explanation.map((p, i) => (
          <p key={i}>
            <BidiText text={p} />
          </p>
        ))}
      </div>
      {template.tryThis.length > 0 && (
        <>
          <h3 className="mt-3 text-xs font-bold text-ink">جرّب بنفسك</h3>
          <ul className="mt-1 list-disc space-y-0.5 ps-4 text-xs text-ink">
            {template.tryThis.map((t, i) => (
              <li key={i}>
                <BidiText text={t} />
              </li>
            ))}
          </ul>
        </>
      )}
      {linked.length > 0 && (
        <>
          <h3 className="mt-3 text-xs font-bold text-ink">الدروس المرتبطة</h3>
          <ul className="mt-1 space-y-0.5 text-xs">
            {linked.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-electric hover:underline">
                  {l.session ? `الحصة ${l.session}: ` : ""}
                  {l.title}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
