import { describe, expect, it } from "vitest";
import { TEMPLATES, templateHref } from "@/lib/circuit/templates";
import { buildCurriculum, lessonHref } from "@/lib/curriculum";
import { DRAFT_AXES, DRAFT_LESSONS, DRAFT_VERSION } from "@/lib/curriculum/draft-data";
import { emptyProgress, formatWhen, parseProgress, RECENT_LIMIT, recordActivity, serializeProgress } from "./progress";
import { createLocalStore, PROGRESS_KEY } from "./store";
import { buildDashboardCatalog, summarizeProgress, type DashboardCatalog } from "./summary";

const lesson = (id: string) => ({ kind: "lesson", id }) as const;
const template = (id: string) => ({ kind: "template", id }) as const;

describe("recordActivity", () => {
  it("records first and last visit and puts the item first in recent", () => {
    let p = recordActivity(emptyProgress(), lesson("l1"), 100);
    p = recordActivity(p, template("t1"), 200);
    p = recordActivity(p, lesson("l1"), 300);
    expect(p.lessons.l1).toEqual({ first: 100, last: 300 });
    expect(p.templates.t1).toEqual({ first: 200, last: 200 });
    expect(p.recent).toEqual([
      { kind: "lesson", id: "l1", at: 300 },
      { kind: "template", id: "t1", at: 200 },
    ]);
  });

  it("does not mutate its input", () => {
    const p = emptyProgress();
    recordActivity(p, lesson("l1"), 1);
    expect(p).toEqual(emptyProgress());
  });

  it("keeps lessons and templates with the same id apart", () => {
    const p = recordActivity(recordActivity(emptyProgress(), lesson("x"), 1), template("x"), 2);
    expect(p.recent).toHaveLength(2);
  });

  it("keeps at most RECENT_LIMIT recent entries", () => {
    let p = emptyProgress();
    for (let i = 0; i < RECENT_LIMIT + 5; i++) p = recordActivity(p, lesson(`l${i}`), i);
    expect(p.recent).toHaveLength(RECENT_LIMIT);
    expect(p.recent[0].id).toBe(`l${RECENT_LIMIT + 4}`);
    expect(Object.keys(p.lessons)).toHaveLength(RECENT_LIMIT + 5);
  });
});

describe("parseProgress", () => {
  it("round-trips", () => {
    const p = recordActivity(recordActivity(emptyProgress(), lesson("l1"), 5), template("t1"), 9);
    expect(parseProgress(serializeProgress(p))).toEqual(p);
  });

  it("returns empty progress for missing, broken or foreign data", () => {
    for (const json of [null, "", "{", "[]", "42", '{"version":2,"lessons":{}}']) {
      expect(parseProgress(json), String(json)).toEqual(emptyProgress());
    }
  });

  it("drops only the broken entries", () => {
    const json = JSON.stringify({
      version: 1,
      lessons: { ok: { first: 1, last: 2 }, bad: { first: "x", last: 2 }, reversed: { first: 5, last: 1 }, none: null },
      templates: "nope",
      recent: [
        { kind: "lesson", id: "ok", at: 2 },
        { kind: "exam", id: "e", at: 3 },
        { kind: "lesson", id: "ok", at: 1 },
        null,
      ],
    });
    expect(parseProgress(json)).toEqual({
      version: 1,
      lessons: { ok: { first: 1, last: 2 } },
      templates: {},
      recent: [{ kind: "lesson", id: "ok", at: 2 }],
    });
  });
});

describe("createLocalStore", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
  };

  it("records, loads and clears", () => {
    const storage = memory();
    const store = createLocalStore(() => storage);
    store.record(lesson("l1"), 10);
    store.record(template("t1"), 20);
    expect(store.load().recent.map((e) => e.id)).toEqual(["t1", "l1"]);
    expect(storage.data.has(PROGRESS_KEY)).toBe(true);
    store.clear();
    expect(store.load()).toEqual(emptyProgress());
  });

  it("keeps working when storage is unavailable", () => {
    const store = createLocalStore(() => {
      throw new Error("blocked");
    });
    expect(() => store.record(lesson("l1"))).not.toThrow();
    expect(store.load()).toEqual(emptyProgress());
    expect(() => store.clear()).not.toThrow();
  });
});

describe("summarizeProgress", () => {
  const catalog: DashboardCatalog = {
    axes: [
      {
        id: "a1",
        order: 1,
        title: "المحور الأول",
        href: "/a1",
        lessons: [
          { id: "l1", title: "درس 1", session: 1, href: "/a1/l1", templates: ["t1", "t2"] },
          { id: "l2", title: "درس 2", href: "/a1/l2", templates: ["t2"] },
        ],
      },
      {
        id: "a2",
        order: 2,
        title: "المحور الثاني",
        href: "/a2",
        lessons: [{ id: "l3", title: "درس 3", href: "/a2/l3", templates: ["t2", "gone"] }],
      },
    ],
    templates: { t1: { title: "قالب 1", href: "/lab?t1" }, t2: { title: "قالب 2", href: "/lab?t2" } },
  };

  it("counts opened lessons and templates per axis and overall", () => {
    let p = emptyProgress();
    p = recordActivity(p, lesson("l1"), 1);
    p = recordActivity(p, template("t2"), 2);
    p = recordActivity(p, lesson("removed-lesson"), 3);
    const s = summarizeProgress(p, catalog);
    expect(s).toMatchObject({ lessonsOpened: 1, lessonsTotal: 3, templatesOpened: 1, templatesTotal: 2 });
    expect(s.axes.map((a) => [a.lessonsOpened, a.lessonsTotal, a.templatesOpened, a.templatesTotal])).toEqual([
      [1, 2, 1, 2],
      [0, 1, 1, 1],
    ]);
  });

  it("resolves recent activity and skips items that no longer exist", () => {
    let p = emptyProgress();
    p = recordActivity(p, lesson("l1"), 1);
    p = recordActivity(p, template("gone"), 2);
    p = recordActivity(p, template("t1"), 3);
    const { recent } = summarizeProgress(p, catalog);
    expect(recent).toEqual([
      { kind: "template", id: "t1", at: 3, title: "قالب 1", href: "/lab?t1", context: "دارة في المختبر" },
      { kind: "lesson", id: "l1", at: 1, title: "درس 1", href: "/a1/l1", context: "الحصة 1 · المحور 1: المحور الأول" },
    ]);
  });

  it("limits recent activity", () => {
    let p = emptyProgress();
    p = recordActivity(p, lesson("l1"), 1);
    p = recordActivity(p, lesson("l2"), 2);
    expect(summarizeProgress(p, catalog, 1).recent.map((r) => r.id)).toEqual(["l2"]);
  });
});

describe("buildDashboardCatalog", () => {
  const curriculum = buildCurriculum(DRAFT_VERSION, DRAFT_AXES, DRAFT_LESSONS);
  const catalog = buildDashboardCatalog(curriculum, TEMPLATES, {
    axis: (slug) => `/curriculum/${slug}`,
    lesson: (axisSlug, lessonSlug) => lessonHref({ slug: axisSlug }, { slug: lessonSlug }),
    template: templateHref,
  });

  it("covers every lesson and template of the real data", () => {
    expect(catalog.axes.flatMap((a) => a.lessons)).toHaveLength(DRAFT_LESSONS.length);
    expect(Object.keys(catalog.templates)).toHaveLength(TEMPLATES.length);
    const s = summarizeProgress(emptyProgress(), catalog);
    expect(s.lessonsTotal).toBe(DRAFT_LESSONS.length);
    expect(s.templatesTotal).toBe(TEMPLATES.length);
  });

  it("links each template to its lessons", () => {
    const linked = new Set(catalog.axes.flatMap((a) => a.lessons.flatMap((l) => l.templates)));
    for (const t of TEMPLATES) expect(linked.has(t.slug), t.slug).toBe(t.lessonSlugs.length > 0);
  });
});

describe("formatWhen", () => {
  const now = new Date(2026, 9, 24, 10).getTime();
  it("names recent days and falls back to a date", () => {
    expect(formatWhen(new Date(2026, 9, 24, 1).getTime(), now)).toBe("اليوم");
    expect(formatWhen(new Date(2026, 9, 23, 23).getTime(), now)).toBe("أمس");
    expect(formatWhen(new Date(2026, 9, 22).getTime(), now)).toBe("منذ يومين");
    expect(formatWhen(new Date(2026, 9, 19).getTime(), now)).toBe("منذ 5 أيام");
    expect(formatWhen(new Date(2026, 8, 1).getTime(), now)).toBe("1/9/2026");
  });
});
