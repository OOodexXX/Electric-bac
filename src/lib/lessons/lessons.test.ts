import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LESSON_SOURCES } from "@/content/lessons";
import { templatesForLesson } from "../circuit/templates";
import { DRAFT_LESSONS } from "../curriculum/draft-data";
import { getCurriculum, isUnknownCurriculumPath } from "../curriculum";
import { getLessonContent, renderLessonMarkdown } from ".";
import { parseLessonContent } from "./parse";

const file = (body: string, meta = "status: draft\nsource: اختبار") => `---\n${meta}\n---\n${body}`;

describe("parseLessonContent", () => {
  it("splits the file into tabs by their exact labels and flags assistant drafts", () => {
    const c = parseLessonContent(file("## الفهم المبسط\nنص.\n\n## مثال محلول (مسودة المساعد)\n### المعطيات\nنص آخر."));
    expect(c.status).toBe("draft");
    expect(c.source).toBe("اختبار");
    expect(c.sections.simple).toEqual({ markdown: "نص.", assistantDraft: false });
    expect(c.sections.example).toEqual({ markdown: "### المعطيات\nنص آخر.", assistantDraft: true });
    expect(c.sections.quiz).toBeUndefined();
  });

  it("rejects unknown or repeated headings, empty sections, text before the first heading and bad metadata", () => {
    expect(() => parseLessonContent(file("## ملخص\nنص"))).toThrow("عنوان قسم غير معروف");
    expect(() => parseLessonContent(file("## الفهم المبسط\nأ\n## الفهم المبسط\nب"))).toThrow("مكرر");
    expect(() => parseLessonContent(file("## الفهم المبسط\n\n## أخطاء شائعة\nنص"))).toThrow("فارغ");
    expect(() => parseLessonContent(file("مقدمة\n## الفهم المبسط\nنص"))).toThrow("قبل أول قسم");
    expect(() => parseLessonContent(file("## الفهم المبسط\nنص", "status: done\nsource: س"))).toThrow("حالة غير معروفة");
    expect(() => parseLessonContent(file("## الفهم المبسط\nنص", "status: draft"))).toThrow("source");
    expect(() => parseLessonContent("## الفهم المبسط\nنص")).toThrow("ترويسة");
  });
});

describe("renderLessonMarkdown", () => {
  it("renders inline and block math with KaTeX, left to right", () => {
    const html = renderLessonMarkdown("المعادلة $KM = m \\cdot \\overline{s}$ هنا.\n\n$$f = \\frac{1}{T}$$");
    expect(html).toMatch(/<span dir="ltr" class="math"><span class="katex">/);
    expect(html).toMatch(/<div dir="ltr" class="math-block"><span class="katex-display">/);
  });

  it("isolates Latin runs inside Arabic text, without breaking HTML entities", () => {
    const html = renderLessonMarkdown("الحساس S1 يكشف العلبة & يرسل إشارة <5 V.");
    expect(html).toContain('<bdi dir="ltr">S1</bdi>');
    expect(html).toContain("&amp;");
    expect(html).not.toContain("<bdi dir=\"ltr\">amp");
  });

  it("wraps tables so they scroll on narrow screens, and keeps <details> answers", () => {
    const html = renderLessonMarkdown("| أ | ب |\n|---|---|\n| 1 | 2 |\n\n<details>\n<summary>الجواب</summary>\n\nنص الجواب.\n\n</details>");
    expect(html).toContain('<div class="table-scroll"><table>');
    expect(html).toContain("<details>");
    expect(html).toContain("<p>نص الجواب.</p>");
  });

  it("shows indented code (assembly programs) left to right and escaped", () => {
    const html = renderLessonMarkdown("برنامج:\n\n    BSF STATUS, RP0 ; <bank 1>\n    BCF TRISB, 0\n");
    expect(html).toContain('<pre dir="ltr" class="code-block"><code>BSF STATUS, RP0 ; &lt;bank 1&gt;\nBCF TRISB, 0</code></pre>');
  });
});

describe("lesson content files", () => {
  const slugs = Object.keys(LESSON_SOURCES);

  it("belong to lessons of the curriculum", () => {
    for (const slug of slugs) expect(DRAFT_LESSONS.some((l) => l.slug === slug), slug).toBe(true);
  });

  it("parse, and every section renders (KaTeX throws on a bad formula)", () => {
    for (const slug of slugs) {
      const content = getLessonContent(slug)!;
      expect(Object.keys(content.sections).length, slug).toBeGreaterThan(0);
      for (const section of Object.values(content.sections)) expect(() => renderLessonMarkdown(section.markdown)).not.toThrow();
    }
  });

  it("link only to lessons that exist", async () => {
    const curriculum = await getCurriculum();
    for (const slug of slugs) {
      for (const section of Object.values(getLessonContent(slug)!.sections)) {
        for (const [, href] of section.markdown.matchAll(/(?<!!)\[[^\]]*\]\((\/[^)\s]+)\)/g)) {
          expect(href.startsWith("/curriculum/"), `${slug}: ${href}`).toBe(true);
          expect(isUnknownCurriculumPath(curriculum, href), `${slug}: ${href}`).toBe(false);
        }
      }
    }
  });

  it("show only illustrations that exist in public/", () => {
    for (const slug of slugs) {
      for (const section of Object.values(getLessonContent(slug)!.sections)) {
        for (const [, src] of section.markdown.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
          expect(src.startsWith("/lessons/"), `${slug}: ${src}`).toBe(true);
          expect(existsSync(join(process.cwd(), "public", src)), `${slug}: ${src}`).toBe(true);
        }
      }
    }
  });

  it("automated-system-structure: owner sections as given, drafts marked, and its circuit linked", () => {
    const c = getLessonContent("automated-system-structure")!;
    expect(c.status).toBe("draft");
    for (const tab of ["simple", "scientific", "mistakes"] as const) expect(c.sections[tab]?.assistantDraft, tab).toBe(false);
    for (const tab of ["math", "diagram", "experiment", "example", "quiz", "glossary", "related"] as const) {
      expect(c.sections[tab]?.assistantDraft, tab).toBe(true);
    }
    expect(templatesForLesson("automated-system-structure").map((t) => t.slug)).toContain("power-interface-relay");
  });
});
