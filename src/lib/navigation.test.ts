import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  getNavItem,
  isNavActive,
  NAV_ITEMS,
  plannedNavItems,
  SECTION_STATUS_LABELS,
  usableNavItems,
} from "./navigation";

// EB-006 (docs/development-roadmap.md، 3.2): كل رابط في القائمة يعرض حالة قسمه الحقيقية.

const pageSource = (href: string) =>
  readFileSync(fileURLToPath(new URL(`../app${href}/page.tsx`, import.meta.url)), "utf8");

describe("navigation sections", () => {
  it("has unique links, each with a status label", () => {
    expect(new Set(NAV_ITEMS.map((i) => i.href)).size).toBe(NAV_ITEMS.length);
    for (const item of NAV_ITEMS) expect(SECTION_STATUS_LABELS[item.status], item.href).toBeTruthy();
  });

  it("marks a section planned exactly when its page is the placeholder", () => {
    for (const item of NAV_ITEMS) {
      expect(pageSource(item.href).includes("SectionPlaceholder"), item.href).toBe(item.status === "planned");
    }
  });

  it("says what is missing for a partial section, and only for one", () => {
    for (const item of NAV_ITEMS) {
      expect(Boolean(item.pending?.trim()), item.href).toBe(item.status === "partial");
    }
  });

  it("splits sections into usable and planned without losing any", () => {
    const usable = usableNavItems();
    const planned = plannedNavItems();
    expect(usable.length + planned.length).toBe(NAV_ITEMS.length);
    expect(usable.every((i) => i.status !== "planned")).toBe(true);
    expect(planned.every((i) => i.status === "planned")).toBe(true);
    expect(usable.map((i) => i.href)).toContain("/curriculum");
    expect(usable.map((i) => i.href)).toContain("/lab");
  });

  it("finds a section by its link", () => {
    expect(getNavItem("/lab").label).toBe("المختبر");
    expect(() => getNavItem("/nowhere")).toThrow();
  });
});

describe("isNavActive", () => {
  it("lights the section and the pages inside it", () => {
    expect(isNavActive("/curriculum", "/curriculum")).toBe(true);
    expect(isNavActive("/curriculum/sequential-logic/d-flipflop", "/curriculum")).toBe(true);
  });

  it("does not light a section whose link only shares the first letters", () => {
    expect(isNavActive("/curriculum-old", "/curriculum")).toBe(false);
    expect(isNavActive("/lab", "/curriculum")).toBe(false);
  });

  it("does not light any section on the home page, and the home link only there", () => {
    for (const item of NAV_ITEMS) expect(isNavActive("/", item.href)).toBe(false);
    expect(isNavActive("/", "/")).toBe(true);
    expect(isNavActive("/lab", "/")).toBe(false);
  });
});
