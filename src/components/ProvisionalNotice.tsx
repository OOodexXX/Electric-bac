import type { CurriculumVersion } from "@/lib/curriculum";

// تنبيه ظاهر ما دامت نسخة المنهج غير مراجعة (القاعدة: لا نقدّم محتوى غير مراجع كأنه رسمي).
export function ProvisionalNotice({ version }: { version: CurriculumVersion }) {
  if (!version.provisional) return null;

  return (
    <div role="note" className="rounded-lg border border-warn/40 bg-warn-soft p-4 text-sm">
      <p className="font-semibold text-ink">خريطة أولية — ليست المنهج الرسمي</p>
      <p className="mt-1 text-muted">{version.sourceNote}</p>
    </div>
  );
}
