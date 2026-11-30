import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getTemplate } from "../circuit/templates";
import { EXERCISE_SOURCES } from "@/content/exercises";
import { DRAFT_AXES, DRAFT_LESSONS } from "../curriculum/draft-data";
import { renderLessonMarkdown } from "../lessons";
import { axesWithExercises, getAxisExercises } from ".";
import { parseExerciseFile } from "./parse";

const file = (body: string, meta = "axis: a\nstatus: draft\nsource: اختبار") => `---\n${meta}\n---\n${body}`;
const solved = "نص.\n\n<details>\n<summary>الحل</summary>\n\nحل.\n\n</details>";

describe("parseExerciseFile", () => {
  it("groups exercises by lesson, with level and stable ids", () => {
    const f = parseExerciseFile(file(`## l-one\n### أول [سهل]\n${solved}\n### ثانٍ [صعب]\n${solved}\n## l-two\n### ثالث [متوسط]\n${solved}`));
    expect(f.axisSlug).toBe("a");
    expect(f.exercises.map((e) => [e.id, e.title, e.level])).toEqual([
      ["l-one-1", "أول", "سهل"],
      ["l-one-2", "ثانٍ", "صعب"],
      ["l-two-1", "ثالث", "متوسط"],
    ]);
  });

  it("rejects missing levels, missing solutions, stray text and bad metadata", () => {
    expect(() => parseExerciseFile(file(`## l\n### بلا مستوى\n${solved}`))).toThrow("مستوى");
    expect(() => parseExerciseFile(file(`## l\n### ع [سهل جدا]\n${solved}`))).toThrow("مستوى غير معروف");
    expect(() => parseExerciseFile(file("## l\n### ع [سهل]\nنص بلا حل"))).toThrow("بلا حل");
    expect(() => parseExerciseFile(file(`### ع [سهل]\n${solved}`))).toThrow("قبل أول قسم");
    expect(() => parseExerciseFile(file(`نص\n## l\n### ع [سهل]\n${solved}`))).toThrow("خارج التمارين");
    expect(() => parseExerciseFile(file(`## l\n### ع [سهل]\n${solved}`, "status: draft\nsource: س"))).toThrow("axis");
  });
});

describe("exercise files", () => {
  it("are keyed by an axis that exists, and match their header", () => {
    for (const slug of Object.keys(EXERCISE_SOURCES)) {
      expect(DRAFT_AXES.some((a) => a.slug === slug), slug).toBe(true);
      expect(getAxisExercises(slug)!.axisSlug).toBe(slug);
    }
  });

  it("only use lessons of their own axis, and every exercise renders (KaTeX throws on a bad formula)", () => {
    for (const slug of axesWithExercises()) {
      const axis = DRAFT_AXES.find((a) => a.slug === slug)!;
      for (const e of getAxisExercises(slug)!.exercises) {
        expect(DRAFT_LESSONS.some((l) => l.slug === e.lessonSlug && l.axisId === axis.id), e.id).toBe(true);
        expect(() => renderLessonMarkdown(e.markdown), e.id).not.toThrow();
      }
    }
  });

  it("show only illustrations that exist in public/, and open only lab templates that exist", () => {
    for (const slug of axesWithExercises()) {
      for (const e of getAxisExercises(slug)!.exercises) {
        for (const [, src] of e.markdown.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
          expect(existsSync(join(process.cwd(), "public", src)), `${e.id}: ${src}`).toBe(true);
        }
        for (const [, t] of e.markdown.matchAll(/\(\/lab\?template=([a-z0-9-]+)\)/g)) {
          expect(getTemplate(t), `${e.id}: ${t}`).toBeDefined();
        }
      }
    }
  });

  it("sequential-logic: at least two exercises for each of its 14 sessions", () => {
    const exercises = getAxisExercises("sequential-logic")!.exercises;
    const sessions = DRAFT_LESSONS.filter((l) => l.axisId === "axis-1" && !l.introductory);
    expect(sessions).toHaveLength(14);
    for (const l of sessions) expect(exercises.filter((e) => e.lessonSlug === l.slug).length, l.slug).toBeGreaterThanOrEqual(2);
  });
});
