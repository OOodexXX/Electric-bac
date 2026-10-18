import Link from "next/link";
import { getNavItem } from "@/lib/navigation";

// صفحة مؤقتة صريحة لقسم لم يُبنَ بعد.
// لا تعرض أزرارًا أو بيانات وهمية: تقول فقط متى سيُبنى القسم.
export function SectionPlaceholder({ href }: { href: string }) {
  const item = getNavItem(href);

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-16">
      <h1 className="text-3xl font-bold text-navy">{item.label}</h1>
      <p className="mt-3 text-lg text-muted">{item.description}</p>

      <div className="mt-8 rounded-lg border border-warn/40 bg-warn-soft p-5">
        <p className="font-semibold text-ink">هذا القسم لم يُبنَ بعد.</p>
        <p className="mt-1 text-muted">
          مخطط له في المرحلة {item.phase} من خطة التنفيذ.
        </p>
      </div>

      <Link
        href="/"
        className="mt-8 inline-block rounded-md bg-navy px-4 py-2 text-white hover:bg-navy-soft"
      >
        العودة إلى الصفحة الرئيسية
      </Link>
    </section>
  );
}
