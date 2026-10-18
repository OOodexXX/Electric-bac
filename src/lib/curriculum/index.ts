import { DRAFT_AXES, DRAFT_LESSONS, DRAFT_VERSION } from "./draft-data";
import type { Axis, AxisWithLessons, Curriculum, CurriculumVersion, Lesson } from "./types";

export type * from "./types";
export { LESSON_TABS, type LessonTabId } from "./lesson-tabs";

// نقطة الدخول الوحيدة لبيانات المنهج.
// الصفحات لا تستورد draft-data مباشرة، حتى يكفي تغيير هذا الملف عند الانتقال إلى Firestore.

export function buildCurriculum(
  version: CurriculumVersion,
  axes: Axis[],
  lessons: Lesson[],
): Curriculum {
  const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;

  return {
    version,
    axes: axes
      .filter((a) => a.versionId === version.id)
      .sort(byOrder)
      .map((axis) => ({
        ...axis,
        lessons: lessons.filter((l) => l.axisId === axis.id).sort(byOrder),
      })),
  };
}

export async function getCurriculum(): Promise<Curriculum> {
  return buildCurriculum(DRAFT_VERSION, DRAFT_AXES, DRAFT_LESSONS);
}

export async function getAxisBySlug(slug: string): Promise<AxisWithLessons | undefined> {
  const { axes } = await getCurriculum();
  return axes.find((a) => a.slug === slug);
}

export type LessonContext = {
  axis: AxisWithLessons;
  lesson: Lesson;
  previous?: Lesson;
  next?: Lesson;
};

// الدرس مع محوره والدرسين السابق والتالي داخل المحور نفسه.
// يُرجع undefined إذا لم يكن الدرس تابعًا لهذا المحور.
export function findLessonContext(
  curriculum: Curriculum,
  axisSlug: string,
  lessonSlug: string,
): LessonContext | undefined {
  const axis = curriculum.axes.find((a) => a.slug === axisSlug);
  if (!axis) return undefined;
  const index = axis.lessons.findIndex((l) => l.slug === lessonSlug);
  if (index === -1) return undefined;
  return {
    axis,
    lesson: axis.lessons[index],
    previous: axis.lessons[index - 1],
    next: axis.lessons[index + 1],
  };
}

export async function getLessonContext(
  axisSlug: string,
  lessonSlug: string,
): Promise<LessonContext | undefined> {
  return findLessonContext(await getCurriculum(), axisSlug, lessonSlug);
}

export function lessonHref(axis: Pick<Axis, "slug">, lesson: Pick<Lesson, "slug">): string {
  return `/curriculum/${axis.slug}/${lesson.slug}`;
}
