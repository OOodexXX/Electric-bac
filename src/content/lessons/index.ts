import automatedSystemStructure from "./automated-system-structure";

// ملفات محتوى الدروس، حسب slug الدرس في المنهج. لإضافة درس: ملف جديد هنا بالصيغة نفسها،
// ثم سطر في هذا الجدول. اختبار src/lib/lessons/lessons.test.ts يتحقق من كل ملف.
export const LESSON_SOURCES: Record<string, string> = {
  "automated-system-structure": automatedSystemStructure,
};
