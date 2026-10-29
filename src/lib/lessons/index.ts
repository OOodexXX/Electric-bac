import { LESSON_SOURCES } from "@/content/lessons";
import { parseLessonContent, type LessonContent } from "./parse";

export { ASSISTANT_DRAFT_MARK, type LessonContent, type LessonSection } from "./parse";
export { renderLessonMarkdown } from "./render";

// محتوى الدروس المكتوبة، حسب slug الدرس. الدروس التي لا ملف لها تبقى تبويباتها «لم يُكتب بعد».
// لاحقًا يُقرأ المحتوى من Firestore (lessons) ويُحرَّر من لوحة الإدارة؛ يكفي تغيير هذا الملف.

const parsed = new Map<string, LessonContent>();

export function getLessonContent(slug: string): LessonContent | undefined {
  const source = LESSON_SOURCES[slug];
  if (source === undefined) return undefined;
  if (!parsed.has(slug)) parsed.set(slug, parseLessonContent(source));
  return parsed.get(slug);
}

export const hasLessonContent = (slug: string) => slug in LESSON_SOURCES;
