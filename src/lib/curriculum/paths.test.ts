import { describe, expect, it } from "vitest";
import { DRAFT_AXES, DRAFT_LESSONS, DRAFT_VERSION } from "./draft-data";
import { buildCurriculum, isUnknownCurriculumPath, lessonHref } from "./index";

const curriculum = buildCurriculum(DRAFT_VERSION, DRAFT_AXES, DRAFT_LESSONS);
const unknown = (path: string) => isUnknownCurriculumPath(curriculum, path);

describe("isUnknownCurriculumPath", () => {
  it("accepts every axis and lesson page", () => {
    for (const axis of curriculum.axes) {
      expect(unknown(`/curriculum/${axis.slug}`), axis.slug).toBe(false);
      for (const lesson of axis.lessons) expect(unknown(lessonHref(axis, lesson))).toBe(false);
    }
  });

  it("rejects unknown axes and lessons", () => {
    const [first, second] = curriculum.axes;
    expect(unknown("/curriculum/nope")).toBe(true);
    expect(unknown(`/curriculum/${first.slug}/nope`)).toBe(true);
    expect(unknown("/curriculum/nope/" + first.lessons[0].slug)).toBe(true);
    // درس موجود لكن تحت محور آخر.
    expect(unknown(lessonHref(second, first.lessons[0]))).toBe(true);
  });

  it("leaves other paths to the router", () => {
    expect(unknown("/curriculum")).toBe(false);
    expect(unknown("/curriculum/a/b/c")).toBe(false);
    expect(unknown("/lab")).toBe(false);
  });
});
