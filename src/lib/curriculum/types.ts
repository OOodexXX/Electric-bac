// نموذج بيانات المنهج (القسم 7 و18 في docs/spec.md).
// الأسماء تطابق مجموعات Firestore المستقبلية: curriculumVersions / curriculumUnits / lessons.

export type ContentStatus = "draft" | "review" | "published" | "archived";

export type CurriculumVersion = {
  id: string;
  title: string;
  schoolYear: string;
  stream: string;
  status: ContentStatus;
  // true ما دامت الخريطة لم تُراجع مع التوزيع السنوي الرسمي.
  provisional: boolean;
  sourceNote: string;
};

// «المحور» في المنهج. في Firestore سيكون مستندًا في curriculumUnits.
export type Axis = {
  id: string;
  versionId: string;
  slug: string;
  order: number;
  title: string;
  // فترة الدراسة حسب التوزيع السنوي، مثل «سبتمبر – أكتوبر».
  period?: string;
  // الحجم الساعي للوحدة التعلمية.
  hours?: number;
  // اختياري: لا نكتب ملخصًا أو متطلبات أو صعوبة قبل مراجعتها.
  summary?: string;
  prerequisites?: string[];
  difficulty?: 1 | 2 | 3;
};

export type Lesson = {
  id: string;
  versionId: string;
  axisId: string;
  slug: string;
  order: number;
  title: string;
  // القسم داخل المحور (مثل «القلابات» أو «السجلات»). الدروس تُعرض مجمعة حسبه.
  section?: string;
  // رقم الحصة في المخطط الزمني الرسمي، وحجمها الساعي.
  session?: number;
  hours?: number;
  frenchTerm?: string;
  // درس تمهيدي أضافه صاحب المنصة: ليس حصة من المخطط الرسمي (لا رقم حصة ولا حجم ساعي).
  introductory?: boolean;
  status: ContentStatus;
};

export type AxisWithLessons = Axis & { lessons: Lesson[] };

export type Curriculum = {
  version: CurriculumVersion;
  axes: AxisWithLessons[];
};
