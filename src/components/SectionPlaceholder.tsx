import Link from "next/link";
import { Icon, navIcon } from "@/components/icons";
import { getNavItem } from "@/lib/navigation";

// صفحة مؤقتة صريحة لقسم لم يُبنَ بعد.
// لا تعرض أزرارًا أو بيانات وهمية: تقول فقط متى سيُبنى القسم.
export function SectionPlaceholder({ href }: { href: string }) {
  const item = getNavItem(href);

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-16">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-electric-soft text-electric">
        <Icon name={navIcon(item.href)} className="h-7 w-7" />
      </span>
      <h1 className="mt-5 text-3xl font-bold text-heading sm:text-4xl">{item.label}</h1>
      <p className="mt-3 text-lg leading-relaxed text-muted">{item.description}</p>

      <div className="notice-warn mt-8 p-5">
        <p className="font-semibold text-heading">هذا القسم لم يُبنَ بعد.</p>
        <p className="mt-1 text-muted">
          مخطط له في المرحلة {item.phase} من خطة التنفيذ.
        </p>
      </div>

      <Link
        href="/"
        className="btn btn-primary mt-8"
      >
        <Icon name="arrowBack" className="h-4 w-4" />
        العودة إلى الصفحة الرئيسية
      </Link>
    </section>
  );
}
