"use client";

import { useEffect } from "react";
import { progressStore } from "@/lib/progress/store";

// يسجل فتح درس في تقدم الطالب (لوحة الطالب). لا يعرض شيئًا.
export function RecordLessonVisit({ lessonId }: { lessonId: string }) {
  useEffect(() => {
    progressStore.record({ kind: "lesson", id: lessonId });
  }, [lessonId]);
  return null;
}
