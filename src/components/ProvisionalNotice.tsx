import type { CurriculumVersion } from "@/lib/curriculum";

// تنبيه ظاهر ما دامت نسخة المنهج غير مراجعة (القاعدة: لا نقدّم محتوى غير مراجع كأنه رسمي).
export function ProvisionalNotice({ version }: { version: CurriculumVersion }) {
  if (!version.provisional) return null;

  return (
    <div role="note" className="notice-warn p-4 text-sm">
      <p className="font-semibold text-heading">نسخة المنهج لم تُؤكَّد بعد</p>
      <p className="mt-1 text-muted">{version.sourceNote}</p>
    </div>
  );
}
