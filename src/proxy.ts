import { NextResponse, type NextRequest } from "next/server";
import { getCurriculum, isUnknownCurriculumPath } from "@/lib/curriculum";

// صفحات المحور والدرس تقرأ params داخل <Suspense> (تنقل فوري)، فلو استدعت notFound()
// هناك لبقيت حالة HTTP 200. لذلك نرفض الروابط غير الموجودة هنا، قبل بدء العرض،
// بإعادة كتابتها إلى مسار لا يطابق أي صفحة فيعرض app/not-found.tsx بحالة 404.
export async function proxy(request: NextRequest) {
  if (isUnknownCurriculumPath(await getCurriculum(), request.nextUrl.pathname)) {
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
}

export const config = {
  matcher: "/curriculum/:path+",
};
