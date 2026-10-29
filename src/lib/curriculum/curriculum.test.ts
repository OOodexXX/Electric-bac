import { describe, expect, it } from "vitest";
import { DRAFT_AXES, DRAFT_LESSONS, DRAFT_VERSION, INTRO_SECTION } from "./draft-data";
import { buildCurriculum } from "./index";
import type { Axis, Lesson } from "./types";

const duplicates = (values: string[]) => values.filter((v, i) => values.indexOf(v) !== i);

describe("draft curriculum data", () => {
  it("has unique axis ids and slugs", () => {
    expect(duplicates(DRAFT_AXES.map((a) => a.id))).toEqual([]);
    expect(duplicates(DRAFT_AXES.map((a) => a.slug))).toEqual([]);
  });

  it("has unique lesson ids and slugs", () => {
    expect(duplicates(DRAFT_LESSONS.map((l) => l.id))).toEqual([]);
    expect(duplicates(DRAFT_LESSONS.map((l) => l.slug))).toEqual([]);
  });

  it("links every lesson to an existing axis of the same version", () => {
    for (const lesson of DRAFT_LESSONS) {
      const axis = DRAFT_AXES.find((a) => a.id === lesson.axisId);
      expect(axis, `axis for ${lesson.slug}`).toBeDefined();
      expect(lesson.versionId).toBe(DRAFT_VERSION.id);
    }
  });

  it("numbers axes 1..n and lessons 1..n inside each axis", () => {
    expect(DRAFT_AXES.map((a) => a.order).sort((a, b) => a - b)).toEqual(
      DRAFT_AXES.map((_, i) => i + 1),
    );
    for (const axis of DRAFT_AXES) {
      const orders = DRAFT_LESSONS.filter((l) => l.axisId === axis.id)
        .map((l) => l.order)
        .sort((a, b) => a - b);
      expect(orders, axis.slug).toEqual(orders.map((_, i) => i + 1));
    }
  });

  it("uses URL-safe slugs", () => {
    for (const slug of [...DRAFT_AXES, ...DRAFT_LESSONS].map((x) => x.slug)) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("follows the official 2026/2027 plan: 9 units, sessions 1 to 77 in order", () => {
    expect(DRAFT_AXES).toHaveLength(9);
    const official = DRAFT_LESSONS.filter((l) => !l.introductory);
    expect(official.map((l) => l.session)).toEqual(Array.from({ length: 77 }, (_, i) => i + 1));
    expect(DRAFT_LESSONS.every((l) => l.section)).toBe(true);
  });

  it("keeps introductory lessons out of the official plan: no session, no hours, first in their axis", () => {
    const intro = DRAFT_LESSONS.filter((l) => l.introductory);
    expect(intro.length).toBeGreaterThan(0);
    for (const l of intro) {
      expect(l.session, l.slug).toBeUndefined();
      expect(l.hours, l.slug).toBeUndefined();
      expect(l.section).toBe(INTRO_SECTION);
      const axisLessons = DRAFT_LESSONS.filter((x) => x.axisId === l.axisId);
      expect(axisLessons.findIndex((x) => !x.introductory)).toBeGreaterThan(axisLessons.indexOf(l));
    }
  });

  it("matches each unit's official hours with the sum of its sessions", () => {
    for (const axis of DRAFT_AXES) {
      const total = DRAFT_LESSONS.filter((l) => l.axisId === axis.id).reduce((sum, l) => sum + (l.hours ?? 0), 0);
      expect(total, axis.slug).toBe(axis.hours);
    }
  });

  it("treats the owner-provided plan as official, while lesson content stays draft", () => {
    expect(DRAFT_VERSION.provisional).toBe(false);
    expect(DRAFT_LESSONS.every((l) => l.status === "draft")).toBe(true);
  });
});

describe("buildCurriculum", () => {
  const version = { ...DRAFT_VERSION, id: "v1" };
  const axis = (id: string, order: number, versionId = "v1"): Axis => ({
    id, versionId, slug: id, order, title: id,
  });
  const lesson = (id: string, axisId: string, order: number): Lesson => ({
    id, versionId: "v1", axisId, slug: id, order, title: id, status: "draft",
  });

  it("sorts axes and lessons by order and nests lessons under their axis", () => {
    const result = buildCurriculum(
      version,
      [axis("b", 2), axis("a", 1)],
      [lesson("a2", "a", 2), lesson("b1", "b", 1), lesson("a1", "a", 1)],
    );
    expect(result.axes.map((a) => a.id)).toEqual(["a", "b"]);
    expect(result.axes[0].lessons.map((l) => l.id)).toEqual(["a1", "a2"]);
    expect(result.axes[1].lessons.map((l) => l.id)).toEqual(["b1"]);
  });

  it("ignores axes from another curriculum version", () => {
    const result = buildCurriculum(version, [axis("a", 1), axis("old", 1, "v0")], []);
    expect(result.axes.map((a) => a.id)).toEqual(["a"]);
  });

  it("keeps axes that have no lessons", () => {
    const result = buildCurriculum(version, [axis("empty", 1)], []);
    expect(result.axes[0].lessons).toEqual([]);
  });
});
