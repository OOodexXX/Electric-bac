// تقدم الطالب: ما فتحه من دروس وقوالب، وآخر نشاطاته.
// حاليًا يُحفظ في المتصفح (store.ts)، وسينتقل لاحقًا إلى Firestore (studentProgress)
// دون تغيير هذا النموذج. فتح درس لا يعني إتقانه (القسم 16 في docs/spec.md):
// لا نسجل هنا إلا «فتح» و«آخر زيارة».

export type ProgressItem = { kind: "lesson"; id: string } | { kind: "template"; id: string };

export type ActivityEntry = ProgressItem & { at: number };

// أول وآخر مرة فُتح فيها العنصر (بالميلي ثانية).
export type Visit = { first: number; last: number };

export type LocalProgress = {
  version: 1;
  // حسب معرّف الدرس (lesson.id).
  lessons: Record<string, Visit>;
  // حسب اسم القالب (template.slug).
  templates: Record<string, Visit>;
  // الأحدث أولًا، وكل عنصر مرة واحدة.
  recent: ActivityEntry[];
};

export const RECENT_LIMIT = 20;

export const emptyProgress = (): LocalProgress => ({ version: 1, lessons: {}, templates: {}, recent: [] });

const sameItem = (a: ProgressItem, b: ProgressItem) => a.kind === b.kind && a.id === b.id;

// تسجيل فتح درس أو قالب. دالة نقية: تُرجع نسخة جديدة.
// تكرار التسجيل نفسه (مثل تشغيل React للتأثير مرتين) لا يضيف إلا تحديث الوقت.
export function recordActivity(progress: LocalProgress, item: ProgressItem, at: number): LocalProgress {
  const key = item.kind === "lesson" ? "lessons" : "templates";
  const previous = progress[key][item.id];
  const visit: Visit = { first: previous ? Math.min(previous.first, at) : at, last: Math.max(previous?.last ?? at, at) };
  const recent = [
    { kind: item.kind, id: item.id, at } as ActivityEntry,
    ...progress.recent.filter((e) => !sameItem(e, item)),
  ].slice(0, RECENT_LIMIT);
  return { ...progress, [key]: { ...progress[key], [item.id]: visit }, recent };
}

const isTime = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

function parseVisits(v: unknown): Record<string, Visit> {
  const out: Record<string, Visit> = {};
  if (typeof v !== "object" || v === null) return out;
  for (const [id, visit] of Object.entries(v)) {
    const { first, last } = (visit ?? {}) as Partial<Visit>;
    if (isTime(first) && isTime(last) && first <= last) out[id] = { first, last };
  }
  return out;
}

function parseRecent(v: unknown): ActivityEntry[] {
  if (!Array.isArray(v)) return [];
  const out: ActivityEntry[] = [];
  for (const e of v) {
    const { kind, id, at } = (e ?? {}) as Partial<ActivityEntry>;
    if ((kind !== "lesson" && kind !== "template") || typeof id !== "string" || !isTime(at)) continue;
    if (out.some((o) => o.kind === kind && o.id === id)) continue;
    out.push({ kind, id, at });
  }
  return out.slice(0, RECENT_LIMIT);
}

// البيانات التالفة أو من إصدار آخر تُرجع تقدمًا فارغًا، والمدخلات التالفة وحدها تُحذف.
export function parseProgress(json: string | null): LocalProgress {
  if (!json) return emptyProgress();
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return emptyProgress();
  }
  if (typeof data !== "object" || data === null || (data as LocalProgress).version !== 1) return emptyProgress();
  const p = data as Record<string, unknown>;
  return { version: 1, lessons: parseVisits(p.lessons), templates: parseVisits(p.templates), recent: parseRecent(p.recent) };
}

export const serializeProgress = (p: LocalProgress) => JSON.stringify(p);

// «اليوم» / «أمس» / «منذ 3 أيام» / تاريخ، حسب التقويم المحلي.
export function formatWhen(at: number, now: number): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const days = day(now) - day(at);
  if (days <= 0) return "اليوم";
  if (days === 1) return "أمس";
  if (days === 2) return "منذ يومين";
  if (days <= 10) return `منذ ${days} أيام`;
  const d = new Date(at);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}
