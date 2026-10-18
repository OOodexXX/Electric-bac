// صيغة العدد مع «درس» حسب قواعد العربية.
export function lessonCountLabel(n: number): string {
  if (n === 0) return "لا توجد دروس بعد";
  if (n === 1) return "درس واحد";
  if (n === 2) return "درسان";
  if (n <= 10) return `${n} دروس`;
  return `${n} درسًا`;
}
