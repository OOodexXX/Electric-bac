import { describe, expect, it } from "vitest";
import { DRAFT_AXES, DRAFT_LESSONS, DRAFT_VERSION } from "./draft-data";
import { buildCurriculum, findLessonContext, lessonHref } from "./index";
import { LESSON_TABS } from "./lesson-tabs";

const curriculum = buildCurriculum(DRAFT_VERSION, DRAFT_AXES, DRAFT_LESSONS);

describe("LESSON_TABS", () => {
  it("has the 10 tabs from spec section 7 with unique ids", () => {
    expect(LESSON_TABS).toHaveLength(10);
    expect(new Set(LESSON_TABS.map((t) => t.id)).size).toBe(10);
  });

  it("uses ids that are valid URL fragments", () => {
    for (const tab of LESSON_TABS) expect(tab.id).toMatch(/^[a-z]+$/);
  });
});

describe("findLessonContext", () => {
  it("returns the lesson with its previous and next lessons", () => {
    const ctx = findLessonContext(curriculum, "sequential-logic", "registers-d");
    expect(ctx?.lesson.slug).toBe("registers-d");
    expect(ctx?.previous?.slug).toBe("logic-gate-clock");
    expect(ctx?.next?.slug).toBe("register-74198");
  });

  it("has no previous lesson for the first and no next for the last", () => {
    // الدرس التمهيدي يسبق الحصة 1.
    const first = findLessonContext(curriculum, "sequential-logic", "automated-system-structure");
    const last = findLessonContext(curriculum, "sequential-logic", "timer-ne555");
    expect(first?.previous).toBeUndefined();
    expect(first?.next?.slug).toBe("memory-electrical");
    expect(last?.next).toBeUndefined();
  });

  it("rejects a lesson requested under the wrong axis", () => {
    expect(findLessonContext(curriculum, "power-motors", "registers-d")).toBeUndefined();
  });

  it("rejects unknown axes and lessons", () => {
    expect(findLessonContext(curriculum, "nope", "registers-d")).toBeUndefined();
    expect(findLessonContext(curriculum, "sequential-logic", "nope")).toBeUndefined();
  });
});

describe("lessonHref", () => {
  it("builds the nested lesson URL", () => {
    expect(lessonHref({ slug: "a" }, { slug: "b" })).toBe("/curriculum/a/b");
  });
});
