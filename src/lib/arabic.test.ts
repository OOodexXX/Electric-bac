import { describe, expect, it } from "vitest";
import { lessonCountLabel } from "./arabic";

describe("lessonCountLabel", () => {
  it.each([
    [0, "لا توجد دروس بعد"],
    [1, "درس واحد"],
    [2, "درسان"],
    [3, "3 دروس"],
    [10, "10 دروس"],
    [11, "11 درسًا"],
  ])("%i → %s", (n, expected) => {
    expect(lessonCountLabel(n)).toBe(expected);
  });
});
