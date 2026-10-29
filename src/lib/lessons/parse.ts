import { LESSON_TABS, type LessonTabId } from "../curriculum/lesson-tabs";
import type { ContentStatus } from "../curriculum/types";

// ملف الدرس: ترويسة قصيرة بين سطرين «---» (status و source)، ثم قسم لكل تبويب يبدأ بعنوان
// «## » يطابق اسم التبويب في lesson-tabs.ts حرفيًا. «(مسودة المساعد)» بعد العنوان تعني أن
// المساعد كتب هذا القسم، فيظهر بتنبيه حتى يراجعه أستاذ. داخل القسم: Markdown عادي،
// والمعادلات بين $…$ (أو $$…$$ في سطر مستقل).

export const ASSISTANT_DRAFT_MARK = "(مسودة المساعد)";

export type LessonSection = { markdown: string; assistantDraft: boolean };

export type LessonContent = {
  status: ContentStatus;
  // من أين جاء المحتوى، ويُعرض للتلميذ.
  source: string;
  sections: Partial<Record<LessonTabId, LessonSection>>;
};

const STATUSES: ContentStatus[] = ["draft", "review", "published", "archived"];

export function parseLessonContent(text: string): LessonContent {
  const lines = text.replace(/\r\n/g, "\n").trim().split("\n");
  if (lines[0] !== "---") throw new Error("ملف الدرس يجب أن يبدأ بترويسة بين سطرين «---».");
  const end = lines.indexOf("---", 1);
  if (end === -1) throw new Error("الترويسة غير مغلقة بسطر «---».");

  const meta: Record<string, string> = {};
  for (const line of lines.slice(1, end)) {
    const i = line.indexOf(":");
    if (i === -1) throw new Error(`سطر ترويسة غير مفهوم: «${line}»`);
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  const status = meta.status as ContentStatus;
  if (!STATUSES.includes(status)) throw new Error(`حالة غير معروفة: «${meta.status}»`);
  if (!meta.source) throw new Error("الترويسة تحتاج إلى source (مصدر المحتوى).");

  const sections: LessonContent["sections"] = {};
  let current: { tab: LessonTabId; assistantDraft: boolean; body: string[] } | null = null;
  const close = () => {
    if (!current) return;
    const markdown = current.body.join("\n").trim();
    if (!markdown) throw new Error(`القسم «${labelOf(current.tab)}» فارغ.`);
    sections[current.tab] = { markdown, assistantDraft: current.assistantDraft };
  };

  for (const line of lines.slice(end + 1)) {
    if (line.startsWith("## ")) {
      close();
      let title = line.slice(3).trim();
      const assistantDraft = title.endsWith(ASSISTANT_DRAFT_MARK);
      if (assistantDraft) title = title.slice(0, -ASSISTANT_DRAFT_MARK.length).trim();
      const tab = LESSON_TABS.find((t) => t.label === title);
      if (!tab) throw new Error(`عنوان قسم غير معروف: «${title}». العناوين المسموحة هي أسماء التبويبات.`);
      if (sections[tab.id]) throw new Error(`القسم «${title}» مكرر.`);
      current = { tab: tab.id, assistantDraft, body: [] };
    } else if (current) {
      current.body.push(line);
    } else if (line.trim()) {
      throw new Error("يوجد نص قبل أول قسم «## ».");
    }
  }
  close();
  return { status, source: meta.source, sections };
}

const labelOf = (id: LessonTabId) => LESSON_TABS.find((t) => t.id === id)!.label;
