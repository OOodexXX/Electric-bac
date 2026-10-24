import { emptyProgress, parseProgress, recordActivity, serializeProgress, type LocalProgress, type ProgressItem } from "./progress";

// مكان حفظ التقدم. الواجهة لا تعرف أين يُحفظ: عند إضافة الحسابات يكفي مخزن
// يكتب في Firestore (studentProgress) ويطبق الواجهة نفسها.
export interface ProgressStore {
  load(): LocalProgress;
  record(item: ProgressItem, at?: number): void;
  clear(): void;
}

export const PROGRESS_KEY = "kahraba.progress";

type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;

// مخزن في المتصفح. إذا كان التخزين غير متاح (نافذة خاصة مثلًا) لا يُحفظ شيء ولا يتوقف الموقع.
export function createLocalStore(storage: () => KeyValue): ProgressStore {
  const load = () => {
    try {
      return parseProgress(storage().getItem(PROGRESS_KEY));
    } catch {
      return emptyProgress();
    }
  };
  return {
    load,
    record(item, at = Date.now()) {
      try {
        storage().setItem(PROGRESS_KEY, serializeProgress(recordActivity(load(), item, at)));
      } catch {
        // نتجاهل.
      }
    },
    clear() {
      try {
        storage().removeItem(PROGRESS_KEY);
      } catch {
        // نتجاهل.
      }
    },
  };
}

export const progressStore: ProgressStore = createLocalStore(() => window.localStorage);
