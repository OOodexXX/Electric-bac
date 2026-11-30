import { EXERCISE_SOURCES } from "@/content/exercises";
import { parseExerciseFile, type ExerciseFile } from "./parse";

export { MAX_STARS, type Exercise, type ExerciseFile, type ExerciseLevel } from "./parse";

// تمارين كل محور، حسب slug المحور. لاحقًا تُقرأ من Firestore وتُدار من لوحة الإدارة؛ يكفي تغيير هذا الملف.

const parsed = new Map<string, ExerciseFile>();

export function getAxisExercises(axisSlug: string): ExerciseFile | undefined {
  const source = EXERCISE_SOURCES[axisSlug];
  if (source === undefined) return undefined;
  if (!parsed.has(axisSlug)) parsed.set(axisSlug, parseExerciseFile(source));
  return parsed.get(axisSlug);
}

export const axesWithExercises = () => Object.keys(EXERCISE_SOURCES);
