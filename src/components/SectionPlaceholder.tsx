import Link from "next/link";
import { Icon, navIcon } from "@/components/icons";
import { SectionStatusChip } from "@/components/SectionStatusChip";
import { getNavItem, usableNavItems } from "@/lib/navigation";

// صفحة «قريبًا» صريحة لقسم لم يُبنَ بعد (docs/development-roadmap.md، 3.7):
// ما القسم وما سيقدمه، وما يمكن للطالب استعماله الآن. لا أزرار أو بيانات وهمية.
export function SectionPlaceholder({ href }: { href: string }) {
  const item = getNavItem(href);
  const usable = usableNavItems();

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-16">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-electric-soft text-electric">
        <Icon name={navIcon(item.href)} className="h-7 w-7" />
      </span>
      <h1 className="mt-5 flex flex-wrap items-center gap-3 text-3xl font-bold text-heading sm:text-4xl">
        {item.label}
        <SectionStatusChip status={item.status} className="text-sm" />
      </h1>
      <p className="mt-3 text-lg leading-relaxed text-muted">سيقدم هذا القسم: {item.description}</p>

      <div className="notice-warn mt-8 p-5">
        <p className="font-semibold text-heading">هذا القسم لم يُبنَ بعد.</p>
        <p className="mt-1 text-muted">مخطط له في المرحلة {item.phase} من 7 مراحل لبناء المنصة.</p>
      </div>

      <h2 className="mt-10 text-xl font-bold text-heading">ما يمكنك استعماله الآن</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {usable.map((section) => (
          <li key={section.href}>
            <Link href={section.href} className="card-link flex h-full items-start gap-3 p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-electric-soft text-electric">
                <Icon name={navIcon(section.href)} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 font-bold text-heading">
                  {section.label}
                  <SectionStatusChip status={section.status} />
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-muted">{section.description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <Link href="/" className="btn btn-secondary mt-8">
        <Icon name="arrowBack" className="h-4 w-4" />
        العودة إلى الصفحة الرئيسية
      </Link>
    </section>
  );
}
