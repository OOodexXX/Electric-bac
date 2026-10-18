import { DRAFT_AXES, DRAFT_LESSONS, DRAFT_VERSION } from "./draft-data";
import type { Axis, AxisWithLessons, Curriculum, CurriculumVersion, Lesson } from "./types";

export type * from "./types";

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
