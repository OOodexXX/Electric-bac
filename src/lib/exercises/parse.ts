import type { ContentStatus } from "../curriculum/types";

// ملف تمارين محور: ترويسة بين سطرين «---» (axis و status و source)، ثم قسم لكل درس يبدأ بـ
// «## slug-الدرس»، وفيه تمارين يبدأ كل منها بـ «### العنوان [★★]»: عدد النجوم هو الصعوبة،
// من ★ (الأسهل) إلى ★★★★ (الأصعب).
// نص التمرين Markdown عادي (نفس صيغة الدروس)، والحل داخل <details> حتى لا يظهر قبل أن يطلبه الطالب.

export const MAX_STARS = 4;
export type ExerciseLevel = 1 | 2 | 3 | 4;

export type Exercise = { id: string; lessonSlug: string; title: string; level: ExerciseLevel; markdown: string };

export type ExerciseFile = {
  axisSlug: string;
  status: ContentStatus;
  source: string;
  exercises: Exercise[];
};

const STATUSES: ContentStatus[] = ["draft", "review", "published", "archived"];

export function parseExerciseFile(text: string): ExerciseFile {
  const lines = text.replace(/\r\n/g, "\n").trim().split("\n");
  if (lines[0] !== "---") throw new Error("ملف التمارين يجب أن يبدأ بترويسة بين سطرين «---».");
  const end = lines.indexOf("---", 1);
  if (end === -1) throw new Error("الترويسة غير مغلقة بسطر «---».");

  const meta: Record<string, string> = {};
  for (const line of lines.slice(1, end)) {
    const i = line.indexOf(":");
    if (i === -1) throw new Error(`سطر ترويسة غير مفهوم: «${line}»`);
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  if (!meta.axis) throw new Error("الترويسة تحتاج إلى axis (slug المحور).");
  const status = meta.status as ContentStatus;
  if (!STATUSES.includes(status)) throw new Error(`حالة غير معروفة: «${meta.status}»`);
  if (!meta.source) throw new Error("الترويسة تحتاج إلى source (مصدر التمارين).");

  const exercises: Exercise[] = [];
  let lessonSlug: string | null = null;
  let current: { title: string; level: ExerciseLevel; body: string[] } | null = null;
  const counts = new Map<string, number>();

  const close = () => {
    if (!current || !lessonSlug) return;
    const markdown = current.body.join("\n").trim();
    if (!markdown) throw new Error(`التمرين «${current.title}» فارغ.`);
    if (!/<details>[\s\S]*<\/details>/.test(markdown)) throw new Error(`التمرين «${current.title}» بلا حل داخل <details>.`);
    const n = (counts.get(lessonSlug) ?? 0) + 1;
    counts.set(lessonSlug, n);
    exercises.push({ id: `${lessonSlug}-${n}`, lessonSlug, title: current.title, level: current.level, markdown });
    current = null;
  };

  for (const line of lines.slice(end + 1)) {
    if (line.startsWith("## ")) {
      close();
      lessonSlug = line.slice(3).trim();
      if (!/^[a-z0-9-]+$/.test(lessonSlug)) throw new Error(`slug درس غير صالح: «${lessonSlug}»`);
    } else if (line.startsWith("### ")) {
      close();
      if (!lessonSlug) throw new Error("تمرين قبل أول قسم «## slug-الدرس».");
      const m = /^(.+?)\s*\[(.+)\]$/.exec(line.slice(4).trim());
      if (!m) throw new Error(`عنوان التمرين يحتاج إلى صعوبة بالنجوم بين قوسين: «${line}»`);
      const stars = m[2].trim();
      if (!/^★{1,4}$/.test(stars)) throw new Error(`صعوبة غير صالحة: «${m[2]}». اكتب من ★ إلى ★★★★.`);
      const level = stars.length as ExerciseLevel;
      current = { title: m[1].trim(), level, body: [] };
    } else if (current) {
      current.body.push(line);
    } else if (line.trim()) {
      throw new Error("يوجد نص خارج التمارين.");
    }
  }
  close();
  return { axisSlug: meta.axis, status, source: meta.source, exercises };
}
